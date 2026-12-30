import { useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSortableTable, SortableHeader, byPath } from "@/hooks/useSortableTable";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import {
  parseShipmentExcel,
  downloadShipmentTemplate,
  groupByShipment,
  detectCampaignFromDate,
  type ShipmentImportRow,
  type ShipmentImportError,
  type MatchedProducer,
} from "@/lib/shipment-excel-utils";
import { Upload, Download, FileSpreadsheet, CheckCircle2, AlertCircle, User } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { isEcakoogHistoricalImport } from "@/lib/historical-import-exception";

export default function ImportShipments() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ShipmentImportRow[]>([]);
  const matchSort = useSortableTable();
  const rowSort = useSortableTable();
  const [errors, setErrors] = useState<ShipmentImportError[]>([]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [matchedProducers, setMatchedProducers] = useState<MatchedProducer[]>([]);
  const [potentialWarnings, setPotentialWarnings] = useState<string[]>([]);
  const [delayWarnings, setDelayWarnings] = useState<string[]>([]);
  const [zoneErrors, setZoneErrors] = useState<string[]>([]);
  const [receiptDuplicates, setReceiptDuplicates] = useState<string[]>([]);
  const [skipPotentialRule, setSkipPotentialRule] = useState(false);

  /**
   * Liste les numéros de reçu du fichier déjà utilisés dans leur registre
   * (chargements actifs) ou répétés dans le fichier pour un même registre.
   */
  async function findReceiptDuplicates(importRows: ShipmentImportRow[]): Promise<string[]> {
    const { data: regs, error: regErr } = await supabase.from("registres").select("id, name");
    if (regErr) throw regErr;
    const regByName = new Map((regs ?? []).map((r) => [r.name.toLowerCase(), r]));
    const dups: string[] = [];
    const byReg = new Map<string, { name: string; receipts: Map<string, number> }>();
    for (const r of importRows) {
      const reg = regByName.get((r.zone || "").toLowerCase());
      const num = String(r.numero_recu ?? "").trim();
      if (!reg || !num) continue;
      const entry = byReg.get(reg.id) ?? { name: reg.name, receipts: new Map<string, number>() };
      entry.receipts.set(num, (entry.receipts.get(num) ?? 0) + 1);
      byReg.set(reg.id, entry);
    }
    for (const [regId, { name, receipts }] of byReg) {
      for (const [num, count] of receipts) {
        if (count > 1) dups.push(`Reçu ${num} — registre « ${name} » : répété ${count} fois dans le fichier`);
      }
      const nums = [...receipts.keys()];
      for (let i = 0; i < nums.length; i += 200) {
        const { data, error } = await supabase
          .from("deliveries")
          .select("receipt_number, shipments!inner(lot_number, connaissement, deleted_at)")
          .eq("registre_id", regId)
          .in("receipt_number", nums.slice(i, i + 200))
          .is("shipments.deleted_at", null);
        if (error) throw error;
        for (const d of (data ?? []) as Array<{ receipt_number: string; shipments: { lot_number: string | null; connaissement: string | null } | null }>) {
          const s = d.shipments;
          const where = s?.lot_number ? `lot ${s.lot_number}` : s?.connaissement ? `connaissement ${s.connaissement}` : "un chargement existant";
          dups.push(`Reçu ${d.receipt_number} — registre « ${name} » : déjà utilisé (${where})`);
        }
      }
    }
    return [...new Set(dups)];
  }

  /** Ligne minimale insérée dans `deliveries` lors d'un import historique. */
  type DeliveryInsert = {
    shipment_id: string;
    producer_id: string;
    receipt_number: string;
    delivery_date: string;
    net_weight: number;
    num_bags: number;
    registre_id: string;
    campaign_label: string;
  };

  /** Producteur tel que retourné par les recherches par code plantation. */
  type ProducerLookup = {
    id?: string;
    plantation_code: string;
    full_name?: string;
    section?: string;
    registre_id?: string;
    remaining_potential?: number | string | null;
    registres?: { name: string } | null;
  };

  // Helper: chunked insert for deliveries
  async function chunkedInsertDeliveries(rows: DeliveryInsert[], chunkSize = 500) {
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const { error } = await supabase.from("deliveries").insert(chunk as never);
      if (error) throw error;
    }
  }

  // Helper: chunked .in() for producers
  async function chunkedProducerLookup(
    selectCols: string,
    codes: string[],
    chunkSize = 500
  ): Promise<ProducerLookup[]> {
    const results: ProducerLookup[] = [];
    for (let i = 0; i < codes.length; i += chunkSize) {
      const chunk = codes.slice(i, i + chunkSize);
      const { data } = await supabase
        .from("producers")
        .select(selectCols)
        .in("plantation_code", chunk)
        .returns<ProducerLookup[]>();
      if (data) results.push(...data);
    }
    return results;
  }


  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDone(false);
    setMatchedProducers([]);
    setPotentialWarnings([]);
    setDelayWarnings([]);
    setZoneErrors([]);
    setReceiptDuplicates([]);
    setSkipPotentialRule(false);


    const buffer = await file.arrayBuffer();
    const result = await parseShipmentExcel(buffer);
    setRows(result.rows);
    setErrors(result.errors);

    if (result.rows.length > 0) {
      const codes = [...new Set(result.rows.map((r) => r.code_plantation))];
      const producers = await chunkedProducerLookup(
        "plantation_code, full_name, section, registre_id, remaining_potential, registres(name)",
        codes
      );

      const producerMap = new Map<string, ProducerLookup>(
        producers.map((p) => [p.plantation_code, p])
      );

      const matched: MatchedProducer[] = codes.map((code) => {
        const dbProducer = producerMap.get(code);

        const fileRow = result.rows.find((r) => r.code_plantation === code);
        return {
          code_plantation: code,
          db_full_name: dbProducer?.full_name || "",
          db_section: dbProducer?.section || "",
          db_cooperative: dbProducer?.registres?.name || "",
          db_remaining_potential: Number(dbProducer?.remaining_potential || 0),
          file_nom_producteur: fileRow?.nom_producteur || "",
          matched: !!dbProducer,
        };
      });
      setMatchedProducers(matched);

      // ✅ NOUVELLE RÈGLE : Vérifier que AUCUN producteur ne dépasse son potentiel restant
      // (même en import historique, maintenant la règle s'applique)
      const weightByCode: Record<string, number> = {};
      for (const r of result.rows) {
        weightByCode[r.code_plantation] = (weightByCode[r.code_plantation] || 0) + r.poids_net;
      }
      const potWarn: string[] = [];
      for (const [code, totalW] of Object.entries(weightByCode)) {
        const potential = producerMap.get(code)?.remaining_potential;
        if (potential !== undefined && totalW > Number(potential)) {
          potWarn.push(`${code} (${totalW.toLocaleString("fr-FR")} kg > potentiel ${Number(potential).toLocaleString("fr-FR")} kg)`);
        }
      }
      // Vérifie que chaque zone du fichier correspond à un registre existant
      const { data: regs } = await supabase.from("registres").select("name, cooperative_id");
      const regNames = new Set((regs ?? []).map((r) => r.name.toLowerCase()));
      const regCoop = new Map((regs ?? []).map((r) => [r.name.toLowerCase(), r.cooperative_id as string]));
      const fileZones = [...new Set(result.rows.map((r) => r.zone.toLowerCase()))];
      const skipPot = isEcakoogHistoricalImport(fileZones.map((z) => regCoop.get(z)));
      setSkipPotentialRule(skipPot);
      if (skipPot) potWarn.length = 0;
      setPotentialWarnings(potWarn);
      const missingZones = [...new Set(result.rows.map((r) => r.zone))].filter((z) => !regNames.has(z.toLowerCase()));
      setZoneErrors(missingZones.map((z) => `Registre « ${z} » : aucun registre correspondant. Créez ce registre avant l'import.`));
      if (missingZones.length > 0) {
        toast({ title: "Registre introuvable", description: `${missingZones.length} registre(s) introuvable(s).`, variant: "destructive" });
      }

      let receiptDups: string[] = [];
      try {
        receiptDups = await findReceiptDuplicates(result.rows);
      } catch (e) {
        console.error(e);
        receiptDups = ["Vérification des numéros de reçu impossible. Une erreur est survenue."];
      }
      setReceiptDuplicates(receiptDups);
      if (receiptDups.length > 0) {
        toast({ title: "Numéros de reçu en double", description: `${receiptDups.length} doublon(s) détecté(s). Import refusé.`, variant: "destructive" });
      }

      const unmatchedCount = matched.filter((m) => !m.matched).length;
      if (result.errors.length === 0 && unmatchedCount === 0 && potWarn.length === 0 && missingZones.length === 0 && receiptDups.length === 0) {
        toast({ title: "Fichier valide", description: `${result.rows.length} lignes prêtes à importer.` });
      }
      if (unmatchedCount > 0) {
        toast({ title: "Producteurs non trouvés", description: `${unmatchedCount} code(s) plantation non trouvé(s) dans le registre.`, variant: "destructive" });
      }
      if (potWarn.length > 0) {
        toast({ title: "Dépassement de potentiel BLOQUANT", description: `${potWarn.length} producteur(s) dépassent leur estimation. Corrigez le fichier avant de continuer.`, variant: "destructive" });
      }
    }

    if (result.errors.length > 0) {
      toast({ title: "Erreurs détectées", description: `${result.errors.length} ligne(s) ignorée(s).`, variant: "destructive" });
    }
  };

  const unmatchedCount = matchedProducers.filter((m) => !m.matched).length;
  // ✅ MODIFIER : potentialWarnings empêche l'import
  const canImport = rows.length > 0 && unmatchedCount === 0 && errors.length === 0 && zoneErrors.length === 0 && potentialWarnings.length === 0 && receiptDuplicates.length === 0;

  const handleImportClick = () => {
    if (!canImport) return;
    executeImport(rows);
  };

  const executeImport = async (importRows: ShipmentImportRow[]) => {
    if (importRows.length === 0) return;
    setSaving(true);

    try {
      // Revérification juste avant l'écriture (un autre chargement a pu être créé entre-temps).
      const lateDups = await findReceiptDuplicates(importRows);
      if (lateDups.length > 0) {
        setReceiptDuplicates(lateDups);
        toast({ title: "Numéros de reçu en double", description: `${lateDups.length} doublon(s) détecté(s). Import refusé.`, variant: "destructive" });
        return;
      }
      const allCodes = [...new Set(importRows.map((r) => r.code_plantation))];
      const producers = await chunkedProducerLookup("id, plantation_code, remaining_potential", allCodes);

      const producerMap = new Map<string, ProducerLookup>(producers.map((p) => [p.plantation_code, p]));

      const { data: existingPartners } = await supabase.from("partners").select("id, name");
      const partnerMap = new Map<string, string>((existingPartners ?? []).map((p) => [p.name.toLowerCase(), p.id]));

      // Load registres for mapping zone -> registre_id
      const { data: regsData } = await supabase.from("registres").select("id, name, cooperative_id");
      const regNameToId = new Map<string, string>((regsData ?? []).map((r) => [r.name.toLowerCase(), r.id]));
      const regIdToCoopId = new Map<string, string>((regsData ?? []).map((r) => [r.id, r.cooperative_id]));


      const groups = groupByShipment(importRows);
      let totalDeliveries = 0;
      let totalShipments = 0;

      for (const [, group] of Object.entries(groups)) {
        const first = group[0];
        const campaignLabel = detectCampaignFromDate(first.date_livraison);

        // Resolve registre_id from zone name
        let registreId: string | null = null;
        if (first.zone) {
          registreId = regNameToId.get(first.zone.toLowerCase()) || null;
        }
        if (!registreId) {
          throw new Error(`Registre introuvable "${first.zone || "(vide)"}". Créez-le d'abord.`);
        }

        let partnerId: string | null = null;
        if (first.partenaire) {
          partnerId = partnerMap.get(first.partenaire.toLowerCase()) || null;
          if (!partnerId) {
            const { data: newPartner } = await supabase
              .from("partners")
              .insert({ name: first.partenaire, cooperative_id: regIdToCoopId.get(registreId) as string })
              .select("id")
              .single();

            if (newPartner) {
              partnerId = newPartner.id;
              partnerMap.set(first.partenaire.toLowerCase(), newPartner.id);
            }
          }
        }

        const totalWeight = group.reduce((s, r) => s + r.poids_net, 0);
        const totalBags = group.reduce((s, r) => s + r.nombre_sacs, 0);

        const dates = group.map((r) => r.date_livraison).filter(Boolean).sort();
        const deliveryStart = dates[0] || first.date_livraison;
        const deliveryEnd = dates[dates.length - 1] || first.date_livraison;

        const { data: shipment, error: shipErr } = await supabase
          .from("shipments")

          .insert({
            connaissement: first.connaissement || null,
            total_weight: totalWeight,
            total_bags: totalBags,
            avg_bag_weight: totalBags > 0 ? Math.round((totalWeight / totalBags) * 100) / 100 : 0,
            project: first.projet || "Ordinaire",
            partner_id: partnerId,
            zone: first.zone || null,
            registre_id: registreId,
            destination: first.destination || "Abidjan",
            campaign_label: campaignLabel || null,
            delivery_start: deliveryStart,
            delivery_end: deliveryEnd,
          } as never)
          .select("id")
          .single();

        if (shipErr) throw shipErr;
        totalShipments++;

        const deliveries: DeliveryInsert[] = group
          .filter((r) => producerMap.has(r.code_plantation))
          .map((r) => ({
            shipment_id: (shipment as { id: string }).id,
            producer_id: producerMap.get(r.code_plantation)!.id as string,
            receipt_number: r.numero_recu,
            delivery_date: r.date_livraison || deliveryStart,
            net_weight: r.poids_net,
            num_bags: r.nombre_sacs,
            registre_id: registreId as string,
            campaign_label: campaignLabel || detectCampaignFromDate(deliveryStart),
          }));


        if (deliveries.length > 0) {
          await chunkedInsertDeliveries(deliveries);
          totalDeliveries += deliveries.length;
        }

        // Le potentiel restant est recalculé automatiquement en base à partir
        // des livraisons réellement enregistrées.

      }

      window.dispatchEvent(new CustomEvent("shipment:saved"));
      toast({ title: "Importation réussie", description: `${totalShipments} chargement(s) et ${totalDeliveries} livraison(s) importé(s).` });
      setDone(true);
      setRows([]);
    } catch (err: unknown) {

      console.error(err);
      toast({ title: "Erreur d'importation", description: "Une erreur est survenue.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const maxReceipt = rows.length > 0
    ? rows.reduce((max, r) => { const num = parseInt(r.numero_recu, 10); return isNaN(num) ? max : Math.max(max, num); }, 0)
    : 0;

  const shipmentGroups = rows.length > 0 ? Object.entries(groupByShipment(rows)) : [];

  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHeader
        icon={FileSpreadsheet}
        title="Importer les anciens chargements"
        description="Reprise historique des chargements existants dans le système."
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" /> Importer les anciens chargements
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Téléchargez le modèle Excel, remplissez-le avec les données de vos anciens chargements, puis importez le fichier.
            Le système fait correspondre chaque code plantation avec le registre producteurs importé dans l'analyse des données.
          </p>
          <div className="flex gap-3 flex-wrap">
            <Button variant="outline" onClick={downloadShipmentTemplate}>
              <Download className="h-4 w-4 mr-2" /> Télécharger le modèle
            </Button>
            <Button onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4 mr-2" /> Charger un fichier Excel
            </Button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleFile} />
          </div>
        </CardContent>
      </Card>

      {rows.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardContent className="pt-6 text-center">
              <p className="text-2xl font-bold">{rows.length}</p>
              <p className="text-sm text-muted-foreground">Lignes valides</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6 text-center">
              <p className="text-2xl font-bold">{shipmentGroups.length}</p>
              <p className="text-sm text-muted-foreground">Chargement(s) détecté(s)</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6 text-center">
              <p className="text-2xl font-bold font-mono">{String(maxReceipt).padStart(6, "0")}</p>
              <p className="text-sm text-muted-foreground">Dernier N° Reçu détecté</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Producer matching with registry details */}
      {matchedProducers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-5 w-5" /> Correspondance avec le registre producteurs ({matchedProducers.filter((m) => m.matched).length}/{matchedProducers.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {unmatchedCount === 0 ? (
              <div className="flex items-center gap-2 text-sm text-green-600 mb-3">
                <CheckCircle2 className="h-4 w-4" />
                Tous les producteurs correspondent au registre.
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm text-destructive mb-3">
                <AlertCircle className="h-4 w-4" />
                {unmatchedCount} producteur(s) non trouvé(s) dans le registre. Importez-les d'abord via « Analyse des données ».
              </div>
            )}
            <div className="max-h-60 overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHeader column="code_plantation" label="Code plantation" sortConfig={matchSort.sortConfig} onToggle={matchSort.toggleSort} />
                    <SortableHeader column="file_nom_producteur" label="Nom (fichier)" sortConfig={matchSort.sortConfig} onToggle={matchSort.toggleSort} />
                    <SortableHeader column="db_full_name" label="Nom (registre)" sortConfig={matchSort.sortConfig} onToggle={matchSort.toggleSort} />
                    <SortableHeader column="db_section" label="Section" sortConfig={matchSort.sortConfig} onToggle={matchSort.toggleSort} />
                    <SortableHeader column="db_cooperative" label="Registre" sortConfig={matchSort.sortConfig} onToggle={matchSort.toggleSort} />
                    <SortableHeader column="db_remaining_potential" label="Potentiel restant" sortConfig={matchSort.sortConfig} onToggle={matchSort.toggleSort} />
                    <SortableHeader column="matched" label="Statut" sortConfig={matchSort.sortConfig} onToggle={matchSort.toggleSort} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matchSort.sortData(matchedProducers, (x, c) => byPath(x, c)).map((m) => (
                    <TableRow key={m.code_plantation} className={!m.matched ? "bg-destructive/5" : ""}>
                      <TableCell className="font-mono text-xs">{m.code_plantation}</TableCell>
                      <TableCell>{m.file_nom_producteur}</TableCell>
                      <TableCell>{m.matched ? m.db_full_name : "—"}</TableCell>
                      <TableCell>{m.matched ? m.db_section : "—"}</TableCell>
                      <TableCell>{m.matched ? m.db_cooperative : "—"}</TableCell>
                      <TableCell>{m.matched ? `${m.db_remaining_potential.toLocaleString("fr-FR")} kg` : "—"}</TableCell>
                      <TableCell>
                        <Badge variant={m.matched ? "default" : "destructive"} className="text-xs">
                          {m.matched ? "Trouvé" : "Non trouvé"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Potential exceeded warnings - NOW BLOCKING */}
      {potentialWarnings.length > 0 && (
        <Card className="border-destructive bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-base text-destructive flex items-center gap-2">
              <AlertCircle className="h-5 w-5" /> ⛔ Dépassement d'estimation - IMPORT BLOQUÉ ({potentialWarnings.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-destructive mb-3 font-medium">
              Les producteurs suivants dépassent leur potentiel de livraison. Veuillez corriger le fichier Excel et réessayer.
            </p>
            <ul className="text-sm space-y-1">
              {potentialWarnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </CardContent>
        </Card>
      )}


      {/* 2-week delay warnings */}
      {delayWarnings.length > 0 && (
        <Card className="border-yellow-500">
          <CardHeader>
            <CardTitle className="text-base text-yellow-600 flex items-center gap-2">
              <AlertCircle className="h-5 w-5" /> Délai insuffisant entre chargements ({delayWarnings.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-sm space-y-1">
              {delayWarnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </CardContent>
        </Card>
      )}

      {receiptDuplicates.length > 0 && (
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-base text-destructive flex items-center gap-2">
              <AlertCircle className="h-5 w-5" /> Numéros de reçu en double ({receiptDuplicates.length}) — import refusé
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-sm space-y-1 max-h-80 overflow-y-auto">
              {receiptDuplicates.map((d, i) => <li key={i}>{d}</li>)}
            </ul>
          </CardContent>
        </Card>
      )}

      {zoneErrors.length > 0 && (
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-base text-destructive flex items-center gap-2">
              <AlertCircle className="h-5 w-5" /> Registres manquants ({zoneErrors.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-sm space-y-1">
              {zoneErrors.map((z, i) => <li key={i}>{z}</li>)}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Errors */}
      {errors.length > 0 && (
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-base text-destructive">Erreurs ({errors.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-sm space-y-1">
              {errors.slice(0, 20).map((e, i) => <li key={i}>Ligne {e.row} : {e.message}</li>)}
              {errors.length > 20 && <li className="text-muted-foreground">... et {errors.length - 20} autres</li>}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Preview */}
      {rows.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Aperçu des données</CardTitle>
              <Button 
                onClick={handleImportClick} 
                disabled={saving || !canImport}
                title={
                  potentialWarnings.length > 0 
                    ? "Impossible : au moins 1 producteur dépasse son potentiel" 
                    : !canImport 
                    ? "Importation impossible : vérifiez les erreurs ci-dessus"
                    : ""
                }
              >
                {saving ? "Importation..." : "Valider et importer"}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="max-h-[50vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHeader column="numero_recu" label="N° Reçu" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="connaissement" label="Connaissement" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="partenaire" label="Partenaire" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="nom" label="Nom" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="prenom" label="Prénom" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="code_plantation" label="Code plantation" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="section" label="Section" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="poids_net" label="Poids net (kg)" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="nombre_sacs" label="Sacs" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="date_livraison" label="Date livraison" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <TableHead>Campagne</TableHead>
                    <SortableHeader column="projet" label="Projet" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                    <SortableHeader column="destination" label="Destination" sortConfig={rowSort.sortConfig} onToggle={rowSort.toggleSort} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rowSort.sortData(rows, (x, c) => byPath(x, c)).map((r, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-mono text-xs">{r.numero_recu}</TableCell>
                      <TableCell>{r.connaissement || "—"}</TableCell>
                      <TableCell>{r.partenaire || "—"}</TableCell>
                      <TableCell>{r.nom}</TableCell>
                      <TableCell>{r.prenom || "—"}</TableCell>
                      <TableCell>{r.code_plantation}</TableCell>
                      <TableCell>{r.section}</TableCell>
                      <TableCell>{r.poids_net.toLocaleString("fr-FR")}</TableCell>
                      <TableCell>{r.nombre_sacs}</TableCell>
                      <TableCell>{r.date_livraison}</TableCell>
                      <TableCell className="text-xs">{detectCampaignFromDate(r.date_livraison)}</TableCell>
                      <TableCell>{r.projet}</TableCell>
                      <TableCell>{r.destination}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {done && (
        <Card className="border-green-500 bg-green-50 dark:bg-green-950/20">
          <CardContent className="flex items-center gap-3 pt-6">
            <CheckCircle2 className="h-5 w-5 text-green-600" />
            <p className="text-sm font-medium">Importation terminée. Les chargements sont visibles dans l'historique.</p>
          </CardContent>
        </Card>
      )}

    </div>
  );
}
