import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSortableTable, SortableHeader, byPath } from "@/hooks/useSortableTable";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Pencil, Package, Users, Weight, Truck, FileSpreadsheet, Loader2, Trash2, Eye } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useCampaignLabels } from "@/hooks/useCampaign";
import { useRegistres } from "@/hooks/useRegistres";
import { useCampaignRegistres } from "@/hooks/useCampaignRegistres";
import { usePartners } from "@/hooks/usePartners";
import { normalizeCampaign } from "@/lib/campaign";


interface ShipmentRow {
  id: string;
  connaissement: string | null;
  zone: string | null;
  total_weight: number | string;
  total_bags: number | string;
  project: string;
  destination: string;
  campaign_label: string | null;
  partner_id: string | null;
  status: string;
  delivery_start: string;
  delivery_end: string;
  driver_name: string | null;
  truck_number: string | null;
  trailer_number: string | null;
  departure_date: string | null;
  lot_number: string | null;
  registres?: { id: string; name: string; cooperative_id: string; cooperatives?: { name: string } | null } | null;
}

interface DeliveryRow {
  shipment_id: string;
  producer_id: string;
}

interface ShipmentWithDetails {
  id: string;
  connaissement: string | null;
  zone: string | null;
  cooperative_id: string | null;
  cooperative_name: string | null;
  total_weight: number;
  total_bags: number;
  project: string;
  destination: string;
  campaign: string;
  partner_id: string | null;
  partner_name: string | null;
  producer_count: number;
  status: string;
  delivery_start: string;
  delivery_end: string;
  driver_name: string | null;
  truck_number: string | null;
  trailer_number: string | null;
  departure_date: string | null;
  lot_number: string | null;
}

const formatDate = (value: string | null | undefined) => {
  if (!value) return "Non renseigné";
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString("fr-FR");
};

interface ProducerInDelivery {
  nom: string | null;
  prenom: string | null;
  full_name: string | null;
  section: string;
  plantation_code: string;
  delivery_potential: number | string;
  carte_ccc: string | null;
}

interface PreviewDeliveryRow {
  producer_id: string;
  net_weight: number;
  num_bags: number;
  delivery_date: string;
  receipt_number: string | null;
  producers: ProducerInDelivery | null;
}

export default function ShipmentDetails() {
  const [shipments, setShipments] = useState<ShipmentWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingShipment, setEditingShipment] = useState<ShipmentWithDetails | null>(null);
  // Listes partagées et mises en cache (plus de requêtes propres à ce composant)
  const { partners } = usePartners();
  const { registres: cooperativesList } = useRegistres();
  const partnerNameById = useMemo(() => new Map(partners.map((p) => [p.id, p.name])), [partners]);


  const [saving, setSaving] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const { labels, activeCampaign } = useCampaignLabels();
  const [campaignFilter, setCampaignFilter] = useState(activeCampaign);
  const { registres: campaignRegistres } = useCampaignRegistres(campaignFilter);
  const [registreFilter, setRegistreFilter] = useState("all");
  const [deleteTarget, setDeleteTarget] = useState<ShipmentWithDetails | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [previewShipment, setPreviewShipment] = useState<ShipmentWithDetails | null>(null);
  const [previewDeliveries, setPreviewDeliveries] = useState<PreviewDeliveryRow[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const queryClient = useQueryClient();

  /**
   * Suppression atomique d'un chargement : la fonction serveur supprime le
   * chargement et toutes ses livraisons, puis le potentiel restant des
   * producteurs est recalculé automatiquement à partir des données réelles.
   */
  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase.rpc("delete_shipment", { _shipment_id: deleteTarget.id });
      if (error) throw error;
      toast({ title: "Chargement supprimé", description: "Le potentiel des producteurs a été restauré." });
      setDeleteTarget(null);
      await fetchAll();
      await queryClient.invalidateQueries();
      window.dispatchEvent(new CustomEvent("shipment:saved"));
    } catch (err) {
      console.error(err);
      toast({ title: "Erreur", description: "Une erreur est survenue.", variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };



  const handleGenerateFiche = async (id: string) => {
    setGeneratingId(id);
    try {
      const { generateShipmentFiche } = await import("@/services/excel/shipment-fiche-excel");
      await generateShipmentFiche(id);
      toast({ title: "Fiche générée" });
    } catch (e) {
      console.error(e);
      toast({ title: "Erreur", description: "Une erreur est survenue.", variant: "destructive" });
    } finally {
      setGeneratingId(null);
    }
  };

  const openPreview = async (s: ShipmentWithDetails) => {
    setPreviewShipment(s);
    setPreviewLoading(true);
    setPreviewDeliveries([]);
    try {
      const { data: deliveries, error } = await supabase
        .from("deliveries")
        .select(
          "producer_id, net_weight, num_bags, delivery_date, receipt_number, producers(nom, prenom, full_name, section, plantation_code, delivery_potential, carte_ccc)"
        )
        .eq("shipment_id", s.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      setPreviewDeliveries((deliveries as unknown as PreviewDeliveryRow[]) || []);
    } catch (err) {
      console.error(err);
      toast({ title: "Erreur", description: "Impossible de charger l'aperçu.", variant: "destructive" });
      setPreviewShipment(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Edit form state
  const [editCoopId, setEditCoopId] = useState("");
  const [editProject, setEditProject] = useState("");
  const [editDestination, setEditDestination] = useState("");
  const [editPartnerId, setEditPartnerId] = useState("");
  const [editConnaissement, setEditConnaissement] = useState("");
  const [editTotalWeight, setEditTotalWeight] = useState("");
  const [editTotalBags, setEditTotalBags] = useState("");
  const [editDriver, setEditDriver] = useState("");
  const [editTruck, setEditTruck] = useState("");
  const [editTrailer, setEditTrailer] = useState("");
  const [editDeparture, setEditDeparture] = useState("");

  const fetchAll = async () => {
    setLoading(true);
    try {
      // Fetch all shipments without limit
      let allShipments: ShipmentRow[] = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from("shipments")
          .select("*, registres(id, name, cooperative_id, cooperatives(name))")
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allShipments = allShipments.concat(data as unknown as ShipmentRow[]);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      // Partenaires et registres proviennent des listes partagées en cache.


      // Fetch producer counts per shipment (all deliveries)
      let allDeliveries: DeliveryRow[] = [];
      from = 0;
      while (true) {
        const { data, error } = await supabase
          .from("deliveries")
          .select("shipment_id, producer_id")
          .range(from, from + pageSize - 1);
        if (error) break;
        if (!data || data.length === 0) break;
        allDeliveries = allDeliveries.concat(data as DeliveryRow[]);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      const producerCountMap = new Map<string, Set<string>>();
      for (const d of allDeliveries) {
        if (!producerCountMap.has(d.shipment_id)) producerCountMap.set(d.shipment_id, new Set());
        producerCountMap.get(d.shipment_id)!.add(d.producer_id);
      }

      const enriched: ShipmentWithDetails[] = allShipments.map((s) => ({
        id: s.id,
        connaissement: s.connaissement,
        zone: s.zone,
        cooperative_id: s.registres?.id || null,
        cooperative_name: s.registres?.name || s.zone || null,
        total_weight: Number(s.total_weight),
        total_bags: Number(s.total_bags),
        project: s.project,
        destination: s.destination,
        campaign: s.campaign_label || "",
        partner_id: s.partner_id,
        partner_name: null,
        producer_count: producerCountMap.get(s.id)?.size || 0,
        status: s.status,
        delivery_start: s.delivery_start,
        delivery_end: s.delivery_end,
        driver_name: s.driver_name,
        truck_number: s.truck_number,
        trailer_number: s.trailer_number,
        departure_date: s.departure_date,
        lot_number: s.lot_number,
      }));

      setShipments(enriched);
    } catch (err) {
      console.error(err);
      toast({ title: "Erreur", description: "Une erreur est survenue.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  // Rafraîchit la liste après l'enregistrement d'un nouveau chargement.
  useEffect(() => {
    const handler = () => { void fetchAll(); };
    window.addEventListener("shipment:saved", handler);
    return () => window.removeEventListener("shipment:saved", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [editProjects, setEditProjects] = useState<{ id: string; name: string }[]>([]);

  const openEdit = (s: ShipmentWithDetails) => {
    setEditingShipment(s);
    void (async () => {
      const { data: reg } = await supabase.from("registres").select("cooperative_id").eq("id", s.cooperative_id || "").maybeSingle();
      let q = supabase.from("projects").select("id, name").eq("is_active", true).order("name");
      if (reg?.cooperative_id) q = q.eq("cooperative_id", reg.cooperative_id);
      const { data, error } = await q;
      if (error) console.error("[ShipmentDetails.projects]", error);
      setEditProjects(data || []);
    })();
    setEditCoopId(s.cooperative_id || "");
    setEditProject(s.project);
    setEditDestination(s.destination);
    setEditPartnerId(s.partner_id || "");
    setEditConnaissement(s.connaissement || "");
    setEditTotalWeight(String(s.total_weight));
    setEditTotalBags(String(s.total_bags));
    setEditDriver(s.driver_name || "");
    setEditTruck(s.truck_number || "");
    setEditTrailer(s.trailer_number || "");
    setEditDeparture(s.departure_date || "");
  };

  const [confirmQty, setConfirmQty] = useState(false);

  const quantitiesChanged = () =>
    !!editingShipment &&
    (Number(editTotalWeight) !== editingShipment.total_weight || Number(editTotalBags) !== editingShipment.total_bags);

  const requestSave = () => {
    if (!editingShipment) return;
    if (quantitiesChanged()) {
      const w = Number(editTotalWeight), b = Number(editTotalBags);
      if (!Number.isInteger(w) || !Number.isInteger(b) || w <= 0 || b <= 0) {
        toast({ title: "Valeurs invalides", description: "Le poids et le nombre de sacs doivent être des entiers positifs.", variant: "destructive" });
        return;
      }
      setConfirmQty(true);
    } else {
      void handleSaveEdit();
    }
  };

  const handleSaveEdit = async () => {
    if (!editingShipment) return;
    setSaving(true);
    try {
      const weight = Number(editTotalWeight);
      const bags = Number(editTotalBags);
      if (quantitiesChanged()) {
        const { data: dels, error: dErr } = await supabase
          .from("deliveries")
          .select("id, producer_id, net_weight, num_bags, delivery_date, producers(delivery_potential)")
          .eq("shipment_id", editingShipment.id);
        if (dErr) throw dErr;
        type D = { id: string; producer_id: string; net_weight: number; num_bags: number; delivery_date: string; producers: { delivery_potential: number } | null };
        const list = (dels || []) as unknown as D[];
        // Autres livraisons de ces producteurs (hors ce chargement), lues par lots.
        const pids = [...new Set(list.map((d) => d.producer_id))];
        const others: { producer_id: string; net_weight: number; delivery_date: string }[] = [];
        for (let k = 0; k < pids.length; k += 200) {
          const { data: o, error: oErr } = await supabase
            .from("deliveries")
            .select("producer_id, net_weight, delivery_date")
            .in("producer_id", pids.slice(k, k + 200))
            .neq("shipment_id", editingShipment.id);
          if (oErr) throw oErr;
          others.push(...((o || []) as typeof others));
        }
        const { redistributeShipment, computeEditCap } = await import("@/lib/shipment-edit");
        let result;
        try {
          result = redistributeShipment(
            list.map((d) => ({
              id: d.id,
              weight: Number(d.net_weight),
              bags: Number(d.num_bags),
              cap: computeEditCap(
                Number(d.producers?.delivery_potential ?? 0),
                d.delivery_date,
                others.filter((o) => o.producer_id === d.producer_id).map((o) => ({ weight: Number(o.net_weight), date: o.delivery_date })),
              ),
            })),
            weight,
            bags,
          );
        } catch (e) {
          toast({ title: "Modification impossible", description: (e as Error).message, variant: "destructive" });
          return;
        }
        const { error: rErr } = await supabase.rpc("update_shipment_quantities" as never, {
          _shipment_id: editingShipment.id, _total_weight: weight, _total_bags: bags, _rows: result,
        } as never);
        if (rErr) throw rErr;
      }
      const selProject = editProjects.find((p) => p.name === editProject);
      const { error } = await supabase
        .from("shipments")
        .update({
          connaissement: editConnaissement || null,
          project: editProject,
          ...(selProject ? { project_id: selProject.id } : {}),
          destination: editDestination,
          partner_id: editPartnerId || null,
          driver_name: editDriver.trim() || null,
          truck_number: editTruck.trim() || null,
          trailer_number: editTrailer.trim() || null,
          departure_date: editDeparture || null,
        })
        .eq("id", editingShipment.id);

      if (error) throw error;
      toast({ title: "Chargement modifié" });
      setEditingShipment(null);
      await fetchAll();
      await queryClient.invalidateQueries();
      window.dispatchEvent(new CustomEvent("shipment:saved"));
    } catch (err) {
      console.error(err);
      // Les messages de validation locaux sont explicites ; les erreurs serveur restent génériques.
      const local = err instanceof Error && !("code" in err);
      const raw = (err as { message?: string })?.message ?? "";
      const description = local
        ? raw
        : raw.includes("bag_weight")
          ? "Le poids moyen par sac dépasse 110 kg sur au moins un producteur."
          : raw.includes("ne correspond pas")
            ? "La répartition ne correspond pas exactement au poids et aux sacs déclarés."
            : "Une erreur est survenue.";
      toast({ title: "Modification impossible", description, variant: "destructive" });
    } finally {
      setSaving(false);
      setConfirmQty(false);
    }
  };

  /** Chargements de la campagne sélectionnée. */
  const campaignShipments = useMemo(
    () => shipments.filter((s) => normalizeCampaign(s.campaign) === campaignFilter),
    [shipments, campaignFilter]
  );

  /**
   * Tous les registres accessibles de la campagne, même sans chargement actif,
   * complétés par ceux portés par les chargements affichés.
   */
  const registreOptions = useMemo(
    () =>
      Array.from(new Set([
        ...campaignRegistres.map((r) => r.name),
        ...campaignShipments.map((s) => s.cooperative_name || ""),
      ].filter(Boolean)))
        .sort((a, b) => a.localeCompare(b, "fr")),
    [campaignRegistres, campaignShipments]
  );

  useEffect(() => {
    if (registreFilter !== "all" && !registreOptions.includes(registreFilter)) setRegistreFilter("all");
  }, [registreOptions, registreFilter]);

  const listSort = useSortableTable();
  const prevSort = useSortableTable();
  const visibleShipments = useMemo(
    () =>
      registreFilter === "all"
        ? campaignShipments
        : campaignShipments.filter((s) => s.cooperative_name === registreFilter),
    [campaignShipments, registreFilter]
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="h-5 w-5" /> Liste des chargements ({visibleShipments.length})
            </CardTitle>
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={campaignFilter} onValueChange={setCampaignFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Campagne" /></SelectTrigger>
                <SelectContent>
                  {labels.map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}{l === activeCampaign ? " (active)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={registreFilter} onValueChange={setRegistreFilter}>
                <SelectTrigger className="w-52"><SelectValue placeholder="Tous les registres" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les registres</SelectItem>
                  {registreOptions.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={fetchAll} disabled={loading}>
                Actualiser
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground text-center py-8">Chargement des données...</p>
          ) : visibleShipments.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Aucun chargement trouvé.</p>
          ) : (
            <div className="overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHeader column="connaissement" label="Connaissement" sortConfig={listSort.sortConfig} onToggle={listSort.toggleSort} />
                    <SortableHeader column="cooperative_name" label="Registre" sortConfig={listSort.sortConfig} onToggle={listSort.toggleSort} />
                    <SortableHeader column="total_weight" label="Poids total (kg)" sortConfig={listSort.sortConfig} onToggle={listSort.toggleSort} />
                    <SortableHeader column="producer_count" label="Producteurs" sortConfig={listSort.sortConfig} onToggle={listSort.toggleSort} />
                    <SortableHeader column="total_bags" label="Sacs" sortConfig={listSort.sortConfig} onToggle={listSort.toggleSort} />
                    <SortableHeader column="project" label="Projet" sortConfig={listSort.sortConfig} onToggle={listSort.toggleSort} />
                    <SortableHeader column="destination" label="Destination" sortConfig={listSort.sortConfig} onToggle={listSort.toggleSort} />
                    <SortableHeader column="partner" label="Partenaire" sortConfig={listSort.sortConfig} onToggle={listSort.toggleSort} />
                    <SortableHeader column="campaign" label="Campagne" sortConfig={listSort.sortConfig} onToggle={listSort.toggleSort} />
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listSort.sortData(visibleShipments, (s, col) => col === "partner" ? ((s.partner_id && partnerNameById.get(s.partner_id)) || null) : byPath(s, col)).map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-mono text-xs">{s.connaissement || "—"}</TableCell>
                      <TableCell>{s.cooperative_name || "—"}</TableCell>
                      <TableCell className="font-semibold">{s.total_weight.toLocaleString("fr-FR")}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Users className="h-3 w-3 text-muted-foreground" />
                          {s.producer_count}
                        </div>
                      </TableCell>
                      <TableCell>{s.total_bags}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">{s.project}</Badge>
                      </TableCell>
                      <TableCell>{s.destination}</TableCell>
                      <TableCell>{(s.partner_id && partnerNameById.get(s.partner_id)) || "—"}</TableCell>
                      <TableCell className="text-xs">{s.campaign}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Aperçu du chargement"
                            onClick={() => openPreview(s)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Télécharger la fiche d'accompagnement"
                            disabled={generatingId === s.id}
                            onClick={() => handleGenerateFiche(s.id)}
                          >
                            {generatingId === s.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <FileSpreadsheet className="h-4 w-4" />
                            )}
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => openEdit(s)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Supprimer le chargement"
                            onClick={() => setDeleteTarget(s)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>

                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>


      {/* Edit Dialog */}
      <Dialog open={!!editingShipment} onOpenChange={(open) => !open && setEditingShipment(null)}>

        <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5" /> Modifier le chargement
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2 overflow-y-auto pr-1 -mr-1 min-h-0">
            <div className="space-y-2">
              <Label>N° Connaissement</Label>
              <Input value={editConnaissement} onChange={(e) => setEditConnaissement(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-1"><Weight className="h-3 w-3" /> Poids total (kg)</Label>
                <Input type="number" value={editTotalWeight} onChange={(e) => setEditTotalWeight(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Nombre de sacs</Label>
                <Input type="number" value={editTotalBags} onChange={(e) => setEditTotalBags(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Registre</Label>
              <Select value={editCoopId} disabled>
                <SelectTrigger className="opacity-60 cursor-not-allowed"><SelectValue placeholder="Sélectionner un registre" /></SelectTrigger>
                <SelectContent>
                  {cooperativesList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Le registre ne peut pas être modifié.</p>
            </div>

            <div className="space-y-2">
              <Label>Projet</Label>
              <Select value={editProject} onValueChange={setEditProject}>
                <SelectTrigger><SelectValue placeholder="Sélectionner un projet" /></SelectTrigger>
                <SelectContent>
                  {editProject && !editProjects.some((p) => p.name === editProject) && (
                    <SelectItem value={editProject}>{editProject}</SelectItem>
                  )}
                  {editProjects.map((p) => (
                    <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Destination</Label>
              <Select value={editDestination} onValueChange={setEditDestination}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Abidjan">Abidjan</SelectItem>
                  <SelectItem value="San-Pedro">San-Pedro</SelectItem>
                  <SelectItem value="Tiassalé">Tiassalé</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Partenaire</Label>
              <Select value={editPartnerId} onValueChange={setEditPartnerId}>
                <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                <SelectContent>
                  {partners.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase">Informations transport</p>
              <div className="space-y-2">
                <Label>Nom du chauffeur</Label>
                <Input value={editDriver} onChange={(e) => setEditDriver(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>N° Camion</Label>
                  <Input value={editTruck} onChange={(e) => setEditTruck(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>N° Remorque</Label>
                  <Input value={editTrailer} onChange={(e) => setEditTrailer(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Date départ</Label>
                <Input type="date" value={editDeparture} onChange={(e) => setEditDeparture(e.target.value)} />
              </div>
            </div>

            <Button onClick={requestSave} disabled={saving} className="w-full">
              {saving ? "Enregistrement..." : "Enregistrer les modifications"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmQty} onOpenChange={(o) => !o && !saving && setConfirmQty(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la modification des quantités ?</AlertDialogTitle>
            <AlertDialogDescription>
              Poids : {editingShipment?.total_weight.toLocaleString("fr-FR")} kg → {Number(editTotalWeight).toLocaleString("fr-FR")} kg.
              Sacs : {editingShipment?.total_bags} → {editTotalBags}.
              La répartition entre les producteurs déjà présents sera recalculée exactement, et leur potentiel mis à jour.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void handleSaveEdit(); }} disabled={saving}>
              {saving ? "Enregistrement..." : "Confirmer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce chargement ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le chargement {deleteTarget?.connaissement || ""} et toutes ses livraisons
              (poids, sacs, dates, reçus) seront placés dans la corbeille. Le potentiel
              restant des producteurs concernés sera automatiquement restauré.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void handleDelete(); }} disabled={deleting}>
              {deleting ? "Suppression..." : "Supprimer définitivement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Preview Dialog */}
      <Dialog open={!!previewShipment} onOpenChange={(open) => !open && setPreviewShipment(null)}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Aperçu du chargement {previewShipment?.connaissement || ""}
            </DialogTitle>
          </DialogHeader>

          {previewLoading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">Chargement de l'aperçu...</div>
          ) : !previewShipment ? null : (
            <div className="space-y-6 overflow-y-auto pr-1">
              {/* Informations générales */}
              <div>
                <h3 className="text-sm font-semibold uppercase text-muted-foreground mb-3">Informations générales</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Numéro de lot</p>
                    <p className="text-sm font-medium">{previewShipment.lot_number || "Non renseigné"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Date du chargement</p>
                    <p className="text-sm font-medium">{formatDate(previewShipment.departure_date)}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Date de livraison début / fin</p>
                    <p className="text-sm font-medium">
                      {formatDate(previewShipment.delivery_start)} — {formatDate(previewShipment.delivery_end)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Campagne</p>
                    <p className="text-sm font-medium">{previewShipment.campaign || "Non renseigné"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Registre</p>
                    <p className="text-sm font-medium">{previewShipment.cooperative_name || "Non renseigné"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Partenaire</p>
                    <p className="text-sm font-medium">{partnerNameById.get(previewShipment.partner_id || "") || "Non renseigné"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Projet</p>
                    <p className="text-sm font-medium">{previewShipment.project || "Non renseigné"}</p>
                  </div>
                </div>
              </div>

              {/* Résumé */}
              <div>
                <h3 className="text-sm font-semibold uppercase text-muted-foreground mb-3">Résumé</h3>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-lg border p-3 space-y-1">
                    <p className="text-xs text-muted-foreground">Poids total</p>
                    <p className="text-base font-semibold">{previewShipment.total_weight.toLocaleString("fr-FR")} kg</p>
                  </div>
                  <div className="rounded-lg border p-3 space-y-1">
                    <p className="text-xs text-muted-foreground">Total de sacs</p>
                    <p className="text-base font-semibold">{previewShipment.total_bags.toLocaleString("fr-FR")}</p>
                  </div>
                  <div className="rounded-lg border p-3 space-y-1">
                    <p className="text-xs text-muted-foreground">Poids moyen / sac</p>
                    <p className="text-base font-semibold">
                      {previewShipment.total_bags > 0
                        ? (previewShipment.total_weight / previewShipment.total_bags).toLocaleString("fr-FR", { maximumFractionDigits: 2 })
                        : "—"} kg
                    </p>
                  </div>
                  <div className="rounded-lg border p-3 space-y-1">
                    <p className="text-xs text-muted-foreground">Producteurs</p>
                    <p className="text-base font-semibold">{previewDeliveries.length}</p>
                  </div>
                </div>
              </div>

              {/* Détail des producteurs */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold uppercase text-muted-foreground">Détail des producteurs</h3>
                {previewDeliveries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun producteur lié à ce chargement.</p>
                ) : (
                  <div className="overflow-auto max-h-[320px] rounded-md border">
                    <Table>
                      <TableHeader className="sticky top-0 bg-background z-10">
                        <TableRow>
                          <SortableHeader column="producers.nom" label="Nom et prénom" sortConfig={prevSort.sortConfig} onToggle={prevSort.toggleSort} className="min-w-[160px]" />
                          <SortableHeader column="producers.carte_ccc" label="Carte CCC" sortConfig={prevSort.sortConfig} onToggle={prevSort.toggleSort} />
                          <SortableHeader column="producers.section" label="Section" sortConfig={prevSort.sortConfig} onToggle={prevSort.toggleSort} />
                          <SortableHeader column="producers.plantation_code" label="Code plantation" sortConfig={prevSort.sortConfig} onToggle={prevSort.toggleSort} />
                          <SortableHeader column="producers.delivery_potential" label="Potentiel (kg)" sortConfig={prevSort.sortConfig} onToggle={prevSort.toggleSort} className="text-right" />
                          <SortableHeader column="net_weight" label="Poids livré (kg)" sortConfig={prevSort.sortConfig} onToggle={prevSort.toggleSort} className="text-right" />
                          <SortableHeader column="num_bags" label="Sacs" sortConfig={prevSort.sortConfig} onToggle={prevSort.toggleSort} className="text-right" />
                          <SortableHeader column="delivery_date" label="Date livraison" sortConfig={prevSort.sortConfig} onToggle={prevSort.toggleSort} />
                          <SortableHeader column="receipt_number" label="N° reçu" sortConfig={prevSort.sortConfig} onToggle={prevSort.toggleSort} />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {prevSort.sortData(previewDeliveries, (x, c) => byPath(x, c)).map((d) => {
                          const p = d.producers;
                          const name = p
                            ? `${p.prenom || ""} ${p.nom || ""}`.trim() || p.full_name || "Non renseigné"
                            : "Non renseigné";
                          return (
                            <TableRow key={d.producer_id}>
                              <TableCell className="font-medium">{name}</TableCell>
                              <TableCell>{p?.carte_ccc || "Non renseigné"}</TableCell>
                              <TableCell>{p?.section || "Non renseigné"}</TableCell>
                              <TableCell className="font-mono text-xs">{p?.plantation_code || "Non renseigné"}</TableCell>
                              <TableCell className="text-right">
                                {p ? Number(p.delivery_potential).toLocaleString("fr-FR") : "Non renseigné"}
                              </TableCell>
                              <TableCell className="text-right font-semibold">
                                {Number(d.net_weight).toLocaleString("fr-FR")}
                              </TableCell>
                              <TableCell className="text-right">{d.num_bags}</TableCell>
                              <TableCell>{formatDate(d.delivery_date)}</TableCell>
                              <TableCell className="font-mono text-xs">{d.receipt_number || "Non renseigné"}</TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <Button variant="outline" onClick={() => setPreviewShipment(null)}>
              Fermer
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>

  );
}
