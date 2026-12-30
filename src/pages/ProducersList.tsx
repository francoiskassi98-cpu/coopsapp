import { useEffect, useState, useCallback, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { Search, Eye, Pencil, Trash2, Upload, RefreshCw, Download, FileSpreadsheet, CheckCircle, AlertCircle, ShieldOff, ToggleLeft, ToggleRight } from "lucide-react";
import { useSortableTable, SortableHeader, type SortValue } from "@/hooks/useSortableTable";
import { toast } from "@/hooks/use-toast";
import { parseExcelFile, downloadImportTemplate, exportToExcel, downloadErrorReport, type ProducerRow, type ImportError, type ImportReport, joinFullName, generateKnfId, buildKnfFileName, normalizeDownloadedName } from "@/lib/excel-utils";
import PageHeader from "@/components/PageHeader";
import { Users as UsersIcon } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useDebounce } from "@/hooks/useDebounce";
import { useCampaignLabels } from "@/hooks/useCampaign";
import { normalizeCampaign } from "@/lib/campaign";
import { useQueryClient } from "@tanstack/react-query";
import type { Database } from "@/integrations/supabase/types";

type ImportMode = "insert" | "update";

const ROWS_STEP = 100;


type ProducerDbRow = Database["public"]["Tables"]["producers"]["Row"];
/** Producteur enrichi du nom de son registre (exposé sous `cooperative` pour le rendu). */
type ProducerListRow = ProducerDbRow & {
  registres?: { id: string; name: string } | null;
  cooperative: string;
};
type ProducerEditForm = Partial<ProducerDbRow>;

export default function Producers() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { cooperativeRefs, isSuperAdmin } = useAuth();
  const [producers, setProducers] = useState<ProducerListRow[]>([]);
  const [search, setSearch] = useState("");
  const [coopFilter, setCoopFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { labels: campaignLabels, activeCampaign } = useCampaignLabels();
  const [campaignFilter, setCampaignFilter] = useState(activeCampaign);
  const [loading, setLoading] = useState(true);
  const [detailProducer, setDetailProducer] = useState<ProducerListRow | null>(null);
  const [editProducer, setEditProducer] = useState<ProducerListRow | null>(null);
  const [deleteProducer, setDeleteProducer] = useState<ProducerListRow | null>(null);
  const [editForm, setEditForm] = useState<ProducerEditForm>({});

  const [saving, setSaving] = useState(false);

  // Import state
  const [importMode, setImportMode] = useState<ImportMode | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ProducerRow[]>([]);
  const [importErrors, setImportErrors] = useState<ImportError[]>([]);
  const [importReport, setImportReport] = useState<ImportReport | null>(null);
  const [importing, setImporting] = useState(false);
  const [importDone, setImportDone] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  // Session de mise à jour verrouillée : fichier KNF attendu en réimport.
  const [updateSession, setUpdateSession] = useState<{ id: string; fileName: string; registre: string } | null>(() => {
    try {
      const raw = sessionStorage.getItem("knf-update-session");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (updateSession) sessionStorage.setItem("knf-update-session", JSON.stringify(updateSession));
    else sessionStorage.removeItem("knf-update-session");
  }, [updateSession]);
  useEffect(() => {
    if (updateSession && !importMode) setImportMode("update");
  }, [updateSession, importMode]);
  useEffect(() => {
    if (!updateSession) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [updateSession]);


  // Cache mémoire par campagne : retour instantané sur la page, rafraîchi après chaque modification.
  const producersCacheKey = useMemo(() => ["producers-list", campaignFilter] as const, [campaignFilter]);

  const loadProducers = useCallback(async () => {
    const cached = queryClient.getQueryData<ProducerListRow[]>(producersCacheKey);
    if (cached) setProducers(cached);
    setLoading(!cached);
    type FetchedProducer = ProducerDbRow & { registres?: { id: string; name: string } | null };
    let allData: FetchedProducer[] = [];
    let from = 0;
    const PAGE = 1000;
    while (true) {
      const { data, error } = await supabase
        .from("producers")
        .select("*, registres(id, name)")
        .eq("campaign_label", campaignFilter)
        .is("deleted_at", null)
        .order("section", { ascending: true })
        .order("nom", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1)
        .returns<FetchedProducer[]>();
      if (error) {
        console.error("[ProducersList] chargement échoué", error);
        toast({ title: "Une erreur est survenue.", description: "Le chargement des producteurs a échoué. Veuillez réessayer.", variant: "destructive" });
        setLoading(false);
        return;
      }
      if (!data || data.length === 0) break;
      allData = allData.concat(data);
      if (data.length < PAGE) break;
      from += PAGE;
    }
    // Compat : expose le nom du registre sous `cooperative` pour tout le rendu existant
    const rows = allData.map((p) => ({ ...p, cooperative: p.registres?.name || "" }));
    queryClient.setQueryData(producersCacheKey, rows);
    setProducers(rows);
    setLoading(false);
  }, [campaignFilter, queryClient, producersCacheKey]);

  useEffect(() => {
    // Affiche le cache instantanément puis rafraîchit en arrière-plan (potentiels à jour).
    loadProducers();
  }, [loadProducers, queryClient, producersCacheKey]);

  // Un chargement créé, modifié, importé, supprimé ou restauré change les potentiels restants.
  useEffect(() => {
    const handler = () => { void loadProducers(); };
    window.addEventListener("shipment:saved", handler);
    return () => window.removeEventListener("shipment:saved", handler);
  }, [loadProducers]);

  // Garde le cache aligné avec les modifications locales (activation/désactivation…).
  useEffect(() => {
    if (!loading) queryClient.setQueryData(producersCacheKey, producers);
  }, [producers, loading, queryClient, producersCacheKey]);


  // Unique cooperatives for filter
  const cooperatives = useMemo(() => {
    const set = new Set<string>();
    producers.forEach((p) => {
      if (p.cooperative) set.add(p.cooperative);
    });
    return Array.from(set).sort();
  }, [producers]);

  const { sortConfig, toggleSort, sortData } = useSortableTable();
  const debouncedSearch = useDebounce(search, 250);
  const [visibleCount, setVisibleCount] = useState(ROWS_STEP);

  const filtered = useMemo(() => {
    const s = debouncedSearch.trim().toLowerCase();
    const base = producers.filter((p) => {
      if (coopFilter !== "all" && p.cooperative !== coopFilter) return false;
      if (statusFilter === "active" && p.is_active === false) return false;
      if (statusFilter === "inactive" && p.is_active !== false) return false;
      if (!s) return true;
      return (
        (p.nom || "").toLowerCase().includes(s) ||
        (p.prenom || "").toLowerCase().includes(s) ||
        p.full_name.toLowerCase().includes(s) ||
        (p.producer_code || "").toLowerCase().includes(s) ||
        p.plantation_code.toLowerCase().includes(s) ||
        (p.carte_ccc || "").toLowerCase().includes(s) ||
        p.section.toLowerCase().includes(s)
      );
    });
    return sortData(base, (item, col): SortValue => {
      if (col === "delivery_potential" || col === "remaining_potential") return Number(item[col]);
      const v: unknown = (item as Record<string, unknown>)[col];
      if (v == null) return null;
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
      return String(v);
    });
  }, [producers, coopFilter, statusFilter, debouncedSearch, sortData]);

  // Rendu progressif : on n'affiche qu'un lot de lignes à la fois pour rester fluide
  // Le filtre registre suit la campagne : si le registre choisi n'existe pas
  // dans la campagne sélectionnée, on revient sur « Tous les registres ».
  useEffect(() => {
    if (loading) return;
    if (coopFilter !== "all" && !cooperatives.includes(coopFilter)) setCoopFilter("all");
  }, [cooperatives, coopFilter, loading]);

  // Un changement de filtre remet à zéro la sélection et le rendu progressif.
  useEffect(() => {
    setSelectedIds(new Set());
    setVisibleCount(ROWS_STEP);
  }, [campaignFilter, coopFilter, statusFilter, debouncedSearch, sortConfig]);


  const visibleRows = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  // --- Statut actif / inactif (individuel et groupé) ---
  const allVisibleSelected = visibleRows.length > 0 && visibleRows.every((p) => selectedIds.has(p.id));

  function toggleSelect(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (visibleRows.every((p) => next.has(p.id))) visibleRows.forEach((p) => next.delete(p.id));
      else visibleRows.forEach((p) => next.add(p.id));
      return next;
    });
  }

  /** Met à jour le statut d'un lot de producteurs en une seule requête groupée. */
  async function setProducersActive(ids: string[], active: boolean) {
    if (ids.length === 0) return;
    setBulkUpdating(true);
    try {
      for (let i = 0; i < ids.length; i += 500) {
        const chunk = ids.slice(i, i + 500);
        const { data, error } = await supabase
          .from("producers")
          .update({ is_active: active })
          .in("id", chunk)
          .select("id");
        if (error) throw error;
        // Sans droit d'écriture, la base ne renvoie aucune erreur mais ne modifie rien.
        if ((data?.length ?? 0) !== chunk.length) {
          await loadProducers();
          throw new Error("Statut non enregistré pour tous les producteurs");
        }
      }
      setProducers((current) =>
        current.map((p) => (ids.includes(p.id) ? { ...p, is_active: active } : p))
      );
      setSelectedIds(new Set());
      toast({
        title: active ? "Producteur(s) activé(s)" : "Producteur(s) désactivé(s)",
        description: `${ids.length} producteur(s) mis à jour.`,
      });
    } catch (err) {
      console.error("[producers] statut", err);
      toast({ title: "Erreur", description: "Une erreur est survenue.", variant: "destructive" });
    } finally {
      setBulkUpdating(false);
    }
  }


  // --- Edit / Delete (existing) ---
  // Sections désactivées (clé = registre_id||section, campagne active)
  const [disabledSections, setDisabledSections] = useState<Set<string>>(new Set());
  const [togglingSections, setTogglingSections] = useState<Set<string>>(new Set());
  const sectionKey = (registreId: string, name: string) => `${registreId}||${name}`;

  const loadDisabledSections = useCallback(async () => {
    const { data, error } = await supabase
      .from("disabled_sections")
      .select("section_name, registre_id")
      .eq("campaign_label", campaignFilter);
    if (error) {
      console.error("[disabled_sections] load", error);
      return;
    }
    setDisabledSections(new Set((data ?? []).map((d) => sectionKey(d.registre_id, d.section_name))));
  }, [campaignFilter]);

  useEffect(() => {
    loadDisabledSections();
  }, [loadDisabledSections]);

  async function toggleSection(sectionName: string, registreId?: string) {
    if (!registreId) {
      toast({ title: "Erreur", description: "Registre introuvable pour cette section.", variant: "destructive" });
      return;
    }
    const key = sectionKey(registreId, sectionName);
    if (togglingSections.has(key)) return;
    const isDisabled = disabledSections.has(key);
    setTogglingSections((current) => new Set(current).add(key));
    const { data: changed, error } = isDisabled
      ? await supabase
          .from("disabled_sections")
          .delete()
          .eq("section_name", sectionName)
          .eq("registre_id", registreId)
          .eq("campaign_label", campaignFilter)
          .select("id")
      : await supabase
          .from("disabled_sections")
          .insert({ section_name: sectionName, registre_id: registreId, campaign_label: campaignFilter })
          .select("id");

    // Une réactivation refusée ne renvoie pas d'erreur : on vérifie qu'une ligne a bien changé.
    if (error || (changed?.length ?? 0) === 0) {
      console.error("[disabled_sections] toggle", error ?? "aucune ligne modifiée");
      toast({
        title: "Erreur",
        description: isDisabled
          ? "La section n'a pas pu être réactivée."
          : "La section n'a pas pu être désactivée.",
        variant: "destructive",
      });
      await loadDisabledSections();
      setTogglingSections((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
      return;
    }
    setDisabledSections((current) => {
      const next = new Set(current);
      if (isDisabled) next.delete(key);
      else next.add(key);
      return next;
    });
    setTogglingSections((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
    toast({ title: `Section "${sectionName}" ${isDisabled ? "réactivée" : "désactivée"}` });
  }

  // Sections uniques (par registre) pour le filtre courant
  const sections = useMemo(() => {
    const map = new Map<string, { name: string; registreId: string; registreName: string }>();
    producers.forEach((p) => {
      if (coopFilter === "all" || p.cooperative === coopFilter) {
        const key = sectionKey(p.registre_id, p.section);
        if (!map.has(key)) map.set(key, { name: p.section, registreId: p.registre_id, registreName: p.cooperative || "" });
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      a.registreName.localeCompare(b.registreName) || a.name.localeCompare(b.name)
    );
  }, [producers, coopFilter]);


  function openEdit(p: ProducerListRow) {
    setEditForm({
      nom: p.nom || "",
      prenom: p.prenom || "",
      section: p.section,
      plantation_code: p.plantation_code,
      registre_id: p.registre_id,
      sexe: p.sexe || "",
      delivery_potential: p.delivery_potential,
      remaining_potential: p.remaining_potential,
      is_active: p.is_active !== false,
      carte_ccc: p.carte_ccc || "",
      commentaire: p.commentaire || "",
    });
    setEditProducer(p);
  }

  async function handleSaveEdit() {
    if (!editProducer) return;
    setSaving(true);
    const { error } = await supabase.from("producers").update(editForm).eq("id", editProducer.id);
    setSaving(false);
    if (error) {
      console.error(error);
      toast({ title: "Erreur", description: "Une erreur est survenue.", variant: "destructive" });
    } else {
      toast({ title: "Producteur modifié avec succès" });
      setEditProducer(null);
      loadProducers();
    }
  }

  async function handleDelete() {
    if (!deleteProducer) return;
    setSaving(true);
    const { error } = await supabase.from("producers").update({ deleted_at: new Date().toISOString() }).eq("id", deleteProducer.id);
    setSaving(false);
    if (error) {
      console.error(error);
      toast({ title: "Erreur", description: "Une erreur est survenue.", variant: "destructive" });
    } else {
      toast({ title: "Producteur supprimé" });
      setDeleteProducer(null);
      loadProducers();
    }
  }

  // --- Export existing data ---
  async function handleExportProducers(cooperative?: string, forUpdate = false) {
    let data = producers;
    if (cooperative && cooperative !== "all") {
      data = producers.filter((p) => p.cooperative === cooperative);
    }
    if (data.length === 0) {
      toast({ title: "Aucune donnée à exporter", variant: "destructive" });
      return;
    }
    // Export dans le MÊME format que le modèle d'import (compat aller-retour)
    const rows = data.map((p) => ({
      "Registre": p.cooperative,
      "Campagne": p.campaign_label || "",
      "Nom": p.nom || "",
      "Prénom": p.prenom || "",
      "Numero du producteur": p.producer_number || "",
      "N° identification nationale du producteur": p.national_id || "",
      "Code du producteur": p.producer_code || "",
      "Sexe": p.sexe || "",
      "Section": p.section,
      "Superficie total cacao": p.total_cocoa_area || 0,
      "Nombre de champ de cacao": p.num_plots || 0,
      "Code de la plantation": p.plantation_code,
      "Potentiel de livraison": p.delivery_potential,
      "Superficie": p.plantation_area || 0,
      "Latitude polygone": p.latitude || 0,
      "Longitude polygone": p.longitude || 0,
      "Statut": p.is_active === false ? "INACTIF" : "ACTIF",
      "Commentaire": p.commentaire || "",
      "Carte CCC": p.carte_ccc || "",
    }));
    if (forUpdate) {
      const registre = cooperative && cooperative !== "all" ? cooperative : "Tous-les-registres";
      const id = generateKnfId();
      const fileName = buildKnfFileName(id, registre);
      await exportToExcel(rows, fileName, "Registre", id);
      setUpdateSession({ id, fileName, registre });
      setImportFile(null);
      setParsedRows([]);
      setImportErrors([]);
      setImportReport(null);
      setImportDone(false);
      toast({ title: "Export réussi", description: `Modifiez puis réimportez exactement « ${fileName} ».` });
      return;
    }
    const suffix = cooperative && cooperative !== "all" ? `-${cooperative}` : "";
    await exportToExcel(rows, `Registre-Producteurs${suffix}.xlsx`, "Registre");
    toast({ title: "Export réussi" });
  }

  // --- Import / Update logic ---
  function openImportDialog(mode: ImportMode) {
    setImportMode(mode);
    setImportFile(null);
    setParsedRows([]);
    setImportErrors([]);
    setImportReport(null);
    setImportDone(false);
  }

  const handleFile = useCallback(async (f: File) => {
    setImportFile(f);
    setImportDone(false);
    const buffer = await f.arrayBuffer();
    const report = await parseExcelFile(buffer);
    if (importMode === "update" && !updateSession) {
      const err: ImportError = { row: 0, column: "Fichier", value: f.name, cause: "Aucun fichier de mise à jour n'a été exporté", expected: "Fichier KNF exporté depuis cette fenêtre", action: "Cliquez d'abord sur « Exporter » ci-dessus, modifiez ce fichier puis réimportez-le.", severity: "error", message: "Exportez d'abord le fichier de mise à jour." };
      setParsedRows([]);
      setImportErrors([err]);
      setImportReport({ ...report, rows: [], errors: [err], validRows: 0, blockingErrors: 1 });
      return;
    }
    if (importMode === "update" && updateSession) {
      const fatal: ImportError[] = [];
      const mk = (column: string, value: string, cause: string, expected: string, action: string): ImportError => ({
        row: 0, column, value, cause, expected, action, severity: "error",
        message: `[${column}] ${cause}. Attendu : ${expected}. ${action}`,
      });
      if (normalizeDownloadedName(f.name) !== updateSession.fileName) {
        fatal.push(mk("Nom du fichier", f.name, "Fichier non reconnu : le nom ne correspond pas au fichier de mise à jour téléchargé", updateSession.fileName, "Importez exactement le fichier exporté, sans le renommer."));
      } else if (report.sessionId && report.sessionId !== updateSession.id) {
        fatal.push(mk("Identifiant du fichier", report.sessionId, "L'identifiant interne du fichier ne correspond pas à la session en cours", updateSession.id, "Importez le fichier exporté lors de cette mise à jour."));
      }
      if (report.unknownHeaders && report.unknownHeaders.length > 0) {
        fatal.push(mk("Structure", report.unknownHeaders.join(", "), `Colonne(s) ajoutée(s) non autorisée(s) : ${report.unknownHeaders.map((h) => `« ${h} »`).join(", ")}`, "Uniquement les colonnes du fichier exporté", "Supprimez les colonnes ajoutées puis réimportez le fichier."));
      }
      if (fatal.length > 0) {
        setParsedRows([]);
        setImportErrors(fatal);
        setImportReport({ ...report, rows: [], errors: fatal, validRows: 0, blockingErrors: fatal.length });
        toast({ title: "Fichier refusé", description: fatal[0].cause, variant: "destructive" });
        return;
      }
    }
    setParsedRows(report.rows);
    setImportErrors(report.errors);
    setImportReport(report);
  }, [importMode, updateSession]);


  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer.files[0];
      if (f) handleFile(f);
    },
    [handleFile]
  );

  const onFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      if (f) handleFile(f);
    },
    [handleFile]
  );

  async function resolveRegistreIds(names: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const uniq = Array.from(new Set(names.map((n) => n.trim()).filter(Boolean)));
    if (uniq.length === 0) return map;

    // Fetch existing registres (RLS scopes them to accessible cooperatives)
    const { data: existing, error: fetchErr } = await supabase
      .from("registres")
      .select("id, name, cooperative_id");
    if (fetchErr) throw fetchErr;
    const byName = new Map<string, { id: string; cooperative_id: string }>();
    (existing ?? []).forEach((r) => byName.set(r.name.trim().toLowerCase(), r));

    const missing: string[] = [];
    for (const name of uniq) {
      const found = byName.get(name.toLowerCase());
      if (found) map.set(name.toLowerCase(), found.id);
      else missing.push(name);
    }

    if (missing.length > 0) {
      if (isSuperAdmin) {
        throw new Error(
          `Registre(s) introuvable(s) : ${missing.join(", ")}. En tant que super admin, créez-les d'abord depuis /gestion/coopératives.`,
        );
      }
      const coopId = cooperativeRefs[0]?.id;
      if (!coopId) {
        throw new Error(
          "Aucune coopérative associée à votre compte. Contactez le super administrateur.",
        );
      }
      for (const name of missing) {
        const { data: newId, error: createErr } = await supabase.rpc(
          "create_registre_for_import",
          { p_name: name, p_cooperative_id: coopId },
        );
        if (createErr) throw createErr;
        if (newId) map.set(name.toLowerCase(), newId as string);
      }
    }

    return map;
  }

  /** Campagne d'une ligne du fichier : colonne « Campagne » si renseignée, sinon campagne active. */
  function rowCampaign(r: ProducerRow): string {
    return normalizeCampaign(r.campaign_label) || activeCampaign;
  }

  /**
   * Reporte les producteurs de la campagne affichée vers la campagne active :
   * les producteurs sont recopiés avec un potentiel restant remis à son niveau initial.
   * Les producteurs déjà présents dans la campagne active sont ignorés.
   */
  async function reportToActiveCampaign() {
    if (campaignFilter === activeCampaign || producers.length === 0) return;
    setReporting(true);
    try {
      const source = producers.filter((p) => coopFilter === "all" || p.cooperative === coopFilter);
      const codes = source.map((p) => p.plantation_code);
      const existing = new Set<string>();
      for (let i = 0; i < codes.length; i += 500) {
        const { data, error } = await supabase
          .from("producers")
          .select("plantation_code")
          .eq("campaign_label", activeCampaign)
          .in("plantation_code", codes.slice(i, i + 500));
        if (error) throw error;
        (data ?? []).forEach((p) => existing.add(p.plantation_code));
      }
      const toInsert = source
        .filter((p) => !existing.has(p.plantation_code))
        .map((p) => ({
          registre_id: p.registre_id,
          campaign_label: activeCampaign,
          nom: p.nom,
          prenom: p.prenom,
          full_name: p.full_name,
          producer_number: p.producer_number,
          national_id: p.national_id,
          producer_code: p.producer_code,
          sexe: p.sexe,
          section: p.section,
          total_cocoa_area: p.total_cocoa_area,
          num_plots: p.num_plots,
          plantation_code: p.plantation_code,
          delivery_potential: p.delivery_potential,
          remaining_potential: p.delivery_potential,
          plantation_area: p.plantation_area,
          latitude: p.latitude,
          longitude: p.longitude,
          num_men: p.num_men,
          num_women: p.num_women,
          is_active: p.is_active !== false,
          carte_ccc: p.carte_ccc,
          commentaire: p.commentaire,
        }));
      if (toInsert.length === 0) {
        toast({ title: "Rien à reporter", description: `Ces producteurs existent déjà en ${activeCampaign}.` });
        return;
      }
      for (let i = 0; i < toInsert.length; i += 200) {
        const { error } = await supabase.from("producers").insert(toInsert.slice(i, i + 200) as never);
        if (error) throw error;
      }
      toast({ title: "Report effectué", description: `${toInsert.length} producteur(s) disponibles en ${activeCampaign}.` });
      await queryClient.invalidateQueries({ queryKey: ["campaign-labels"] });
      setCampaignFilter(activeCampaign);
    } catch (err) {
      console.error("[report campagne]", err);
      toast({ title: "Erreur", description: "Une erreur est survenue.", variant: "destructive" });
    } finally {
      setReporting(false);
    }
  }



  function toDbRow(r: ProducerRow, registreId: string) {
    return {
      registre_id: registreId,
      campaign_label: rowCampaign(r),
      nom: r.nom,
      prenom: r.prenom || null,
      full_name: joinFullName(r.nom, r.prenom),
      producer_number: r.producer_number || null,
      national_id: r.national_id || null,
      producer_code: r.producer_code || null,
      sexe: r.sexe || null,
      section: r.section,
      total_cocoa_area: r.total_cocoa_area || null,
      num_plots: r.num_plots || null,
      plantation_code: r.plantation_code,
      delivery_potential: r.delivery_potential || 0,
      remaining_potential: r.delivery_potential || 0,
      plantation_area: r.plantation_area || null,
      latitude: r.latitude || null,
      longitude: r.longitude || null,
      is_active: r.status !== "INACTIF",
      carte_ccc: r.carte_ccc ? String(r.carte_ccc) : null,
      commentaire: r.commentaire ? String(r.commentaire) : null,
    };
  }

  function describeSupabaseError(err: unknown, step: string): string {
    if (!err) return `Étape « ${step} » : erreur inconnue.`;
    const e = err as { code?: string; message?: string; details?: string; hint?: string };
    const parts: string[] = [`Étape « ${step} »`];
    if (e.code) parts.push(`code ${e.code}`);
    if (e.message) parts.push(e.message);
    if (e.details) parts.push(`détails : ${e.details}`);
    if (e.hint) parts.push(`indice : ${e.hint}`);
    return parts.join(" — ");
  }


  async function confirmImport() {
    if (parsedRows.length === 0) return;
    setImporting(true);
    let step = "préparation";

    try {
      // 1. Resolve registres by name
      step = "résolution des registres";
      const registreMap = await resolveRegistreIds(parsedRows.map((r) => r.cooperative));

      const rowsWithRegistre = parsedRows
        .map((r) => {
          const rid = registreMap.get(r.cooperative.trim().toLowerCase());
          return rid ? { row: r, registreId: rid } : null;
        })
        .filter((x): x is { row: ProducerRow; registreId: string } => !!x);

      if (rowsWithRegistre.length === 0) {
        throw new Error("Aucune ligne ne correspond à un registre accessible.");
      }

      // Campagnes présentes dans le fichier (colonne « Campagne », sinon campagne active)
      const fileCampaigns = Array.from(new Set(rowsWithRegistre.map(({ row }) => rowCampaign(row))));
      const dupKey = (registreId: string, campaign: string, code: string) => `${registreId}|${campaign}|${code}`;
      const fileRegistres = Array.from(new Set(rowsWithRegistre.map((x) => x.registreId)));

      if (importMode === "insert") {
        step = "vérification des codes plantation existants";
        const allCodes = rowsWithRegistre.map(({ row }) => row.plantation_code);
        type ExistingProducer = {
          id: string;
          plantation_code: string;
          campaign_label: string;
          registre_id: string;
          carte_ccc: string | null;
          commentaire: string | null;
          nom: string | null;
          prenom: string | null;
          producer_number: string | null;
          national_id: string | null;
          producer_code: string | null;
          sexe: string | null;
          section: string | null;
          total_cocoa_area: number | null;
          num_plots: number | null;
          plantation_area: number | null;
          latitude: number | null;
          longitude: number | null;
        };
        const existingRows = new Map<string, ExistingProducer>();
        for (let i = 0; i < allCodes.length; i += 500) {
          const chunk = allCodes.slice(i, i + 500);
          const { data, error } = await supabase
            .from("producers")
            .select(
              "id, plantation_code, campaign_label, registre_id, carte_ccc, commentaire, nom, prenom, producer_number, national_id, producer_code, sexe, section, total_cocoa_area, num_plots, plantation_area, latitude, longitude"
            )
            .in("campaign_label", fileCampaigns)
            .in("registre_id", fileRegistres)
            .in("plantation_code", chunk);
          if (error) throw error;
          (data ?? []).forEach((p) =>
            existingRows.set(dupKey(p.registre_id, p.campaign_label, p.plantation_code), p as ExistingProducer)
          );
        }

        const newRows: typeof rowsWithRegistre = [];
        // Complétion non destructive : on ne remplit que les champs vides en base.
        // Les potentiels, le statut et l'historique ne sont jamais modifiés ici.
        const completions: { id: string; payload: Record<string, string | number> }[] = [];

        for (const entry of rowsWithRegistre) {
          const key = dupKey(entry.registreId, rowCampaign(entry.row), entry.row.plantation_code);
          const existing = existingRows.get(key);
          if (!existing) {
            newRows.push(entry);
            continue;
          }
          const src = toDbRow(entry.row, entry.registreId);
          const payload: Record<string, string | number> = {};
          const fillText = (field: keyof ExistingProducer, value: string | null) => {
            const current = existing[field];
            if (value && (current === null || current === undefined || String(current).trim() === "")) {
              payload[field as string] = value;
            }
          };
          const fillNumber = (field: keyof ExistingProducer, value: number | null) => {
            const current = existing[field];
            if (value !== null && value !== undefined && (current === null || current === undefined)) {
              payload[field as string] = value;
            }
          };
          fillText("carte_ccc", src.carte_ccc);
          fillText("commentaire", src.commentaire);
          fillText("nom", src.nom);
          fillText("prenom", src.prenom);
          fillText("producer_number", src.producer_number);
          fillText("national_id", src.national_id);
          fillText("producer_code", src.producer_code);
          fillText("sexe", src.sexe);
          fillText("section", src.section);
          fillNumber("total_cocoa_area", src.total_cocoa_area);
          fillNumber("num_plots", src.num_plots);
          fillNumber("plantation_area", src.plantation_area);
          fillNumber("latitude", src.latitude);
          fillNumber("longitude", src.longitude);
          if (Object.keys(payload).length > 0) completions.push({ id: existing.id, payload });
        }

        if (completions.length > 0) {
          step = "complétion des producteurs existants";
          const CHUNK = 25;
          for (let i = 0; i < completions.length; i += CHUNK) {
            const results = await Promise.all(
              completions.slice(i, i + CHUNK).map((c) => supabase.from("producers").update(c.payload).eq("id", c.id))
            );
            const failed = results.find((r) => r.error);
            if (failed?.error) throw failed.error;
          }
          toast({
            title: `${completions.length} producteur(s) complété(s)`,
            description: "Informations manquantes (dont Carte CCC) ajoutées sans modifier les potentiels.",
          });
        }

        if (newRows.length > 0) {
          step = "insertion des producteurs";
          const toInsert = newRows.map(({ row, registreId }) => toDbRow(row, registreId));
          for (let i = 0; i < toInsert.length; i += 200) {
            const batch = toInsert.slice(i, i + 200);
            const { error } = await supabase.from("producers").insert(batch as never);
            if (error) {
              (error as { __batchIndex?: number }).__batchIndex = i;
              throw error;
            }
          }
          toast({
            title: "Importation réussie",
            description: `${newRows.length} créé(s), ${completions.length} mis à jour, ${existingRows.size} doublon(s) détecté(s), ${importReport?.rejectedRows ?? 0} ligne(s) rejetée(s) — campagne ${fileCampaigns.join(", ")}.`,
          });
        } else if (completions.length === 0) {
          toast({ title: "Aucun changement", description: "Les producteurs du fichier sont déjà à jour." });
        }
      } else {
        // Update mode: upsert par registre + campagne + code plantation
        step = "récupération des producteurs existants";
        const allCodes = rowsWithRegistre.map(({ row }) => row.plantation_code);
        const existingMap = new Map<string, string>();
        for (let i = 0; i < allCodes.length; i += 500) {
          const chunk = allCodes.slice(i, i + 500);
          const { data, error } = await supabase
            .from("producers")
            .select("id, plantation_code, campaign_label, registre_id")
            .in("campaign_label", fileCampaigns)
            .in("registre_id", fileRegistres)
            .in("plantation_code", chunk);
          if (error) throw error;
          (data ?? []).forEach((p) => existingMap.set(dupKey(p.registre_id, p.campaign_label, p.plantation_code), p.id));
        }


        let updatedCount = 0;
        let insertedCount = 0;
        type ProducerInsert = ReturnType<typeof toDbRow>;
        const inserts: ProducerInsert[] = [];
        const updates: { id: string; payload: Omit<ProducerInsert, "registre_id"> }[] = [];

        for (const { row, registreId } of rowsWithRegistre) {
          const payload = toDbRow(row, registreId);
          const existingId = existingMap.get(dupKey(registreId, rowCampaign(row), row.plantation_code));
          if (existingId) {
            const { registre_id: _rid, ...rest } = payload;
            updates.push({ id: existingId, payload: rest });
            updatedCount++;
          } else {
            inserts.push(payload);
            insertedCount++;
          }
        }

        step = "mise à jour des producteurs";
        // Mises à jour groupées par lots parallèles (au lieu d'une requête par ligne)
        const UPDATE_CHUNK = 25;
        for (let i = 0; i < updates.length; i += UPDATE_CHUNK) {
          const results = await Promise.all(
            updates.slice(i, i + UPDATE_CHUNK).map((u) =>
              supabase.from("producers").update(u.payload).eq("id", u.id)
            )
          );
          const failed = results.find((r) => r.error);
          if (failed?.error) throw failed.error;
        }


        if (inserts.length > 0) {
          step = "insertion des nouveaux producteurs";
          for (let i = 0; i < inserts.length; i += 200) {
            const batch = inserts.slice(i, i + 200);
            const { error } = await supabase.from("producers").insert(batch as never);
            if (error) throw error;
          }
        }

        toast({
          title: "Mise à jour réussie",
          description: `${insertedCount} créé(s), ${updatedCount} mis à jour, ${updatedCount} doublon(s) détecté(s), ${importReport?.rejectedRows ?? 0} ligne(s) rejetée(s).`,
        });
      }

      setImportDone(true);
      if (importMode === "update") setUpdateSession(null);
      // La campagne du fichier peut être nouvelle : on rafraîchit la liste des campagnes
      // et on positionne le filtre dessus pour que les données importées soient visibles.
      await queryClient.invalidateQueries({ queryKey: ["campaign-labels"] });
      const targetCampaign = fileCampaigns[0];
      if (targetCampaign && targetCampaign !== campaignFilter) setCampaignFilter(targetCampaign);
      else await loadProducers();
    } catch (err: unknown) {
      console.error("[import producers] échec:", { step, error: err });
      const detail = describeSupabaseError(err, step);
      toast({
        title: "Erreur d'importation",
        description: detail.length > 300 ? detail.slice(0, 297) + "…" : detail,
        variant: "destructive",
      });
    } finally {
      setImporting(false);
    }
  }


  // Export cooperative select for update dialog
  const [exportCoopForUpdate, setExportCoopForUpdate] = useState("all");

  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHeader
        icon={UsersIcon}
        title="Registre des producteurs"
        description="Consulter, filtrer, importer et exporter les producteurs."
      />
      <div className="flex items-center justify-end flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={downloadImportTemplate}>
            <Download className="h-4 w-4 mr-2" />
            Modèle Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => openImportDialog("insert")}>
            <Upload className="h-4 w-4 mr-2" />
            Importer
          </Button>
          <Button variant="outline" size="sm" onClick={() => openImportDialog("update")}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Mettre à jour
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExportProducers(coopFilter)}>
            <FileSpreadsheet className="h-4 w-4 mr-2" />
            Exporter
          </Button>
          {campaignFilter !== activeCampaign && producers.length > 0 && (
            <Button variant="outline" size="sm" onClick={reportToActiveCampaign} disabled={reporting}>
              <RefreshCw className={`h-4 w-4 mr-2 ${reporting ? "animate-spin" : ""}`} />
              Reporter en {activeCampaign}
            </Button>
          )}
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <ShieldOff className="h-4 w-4 mr-2" />
                Gérer sections
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[80vh] overflow-auto">
              <DialogHeader>
                <DialogTitle>Activer / Désactiver des sections</DialogTitle>
                <DialogDescription>Les sections désactivées seront exclues de la création de chargements.</DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                {sections.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune section trouvée</p>
                ) : (
                  sections.map((s) => (
                    <div key={sectionKey(s.registreId, s.name)} className="flex items-center justify-between rounded-md border p-2">
                      <div>
                        <p className="text-sm font-medium">{s.name}</p>
                        <p className="text-xs text-muted-foreground">{s.registreName}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">{disabledSections.has(sectionKey(s.registreId, s.name)) ? "Inactive" : "Active"}</span>
                        <Switch
                          checked={!disabledSections.has(sectionKey(s.registreId, s.name))}
                          disabled={togglingSections.has(sectionKey(s.registreId, s.name))}
                          aria-label={`${disabledSections.has(sectionKey(s.registreId, s.name)) ? "Activer" : "Désactiver"} la section ${s.name}`}
                          onCheckedChange={() => toggleSection(s.name, s.registreId)}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="w-52">
          <Select value={campaignFilter} onValueChange={setCampaignFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Campagne" />
            </SelectTrigger>
            <SelectContent>
              {campaignLabels.map((c) => (
                <SelectItem key={c} value={c}>{c}{c === activeCampaign ? " (active)" : ""}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-60">
          <Select value={coopFilter} onValueChange={setCoopFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Tous les registres" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les registres</SelectItem>
              {cooperatives.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-44">
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as "all" | "active" | "inactive")}>
            <SelectTrigger>
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              <SelectItem value="active">Actifs</SelectItem>
              <SelectItem value="inactive">Inactifs</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="relative w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher par nom, prénom, code producteur, section..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{filtered.length} producteur(s)</CardTitle>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 flex-wrap pt-2">
              <span className="text-sm text-muted-foreground">{selectedIds.size} sélectionné(s)</span>
              <Button size="sm" variant="outline" disabled={bulkUpdating} onClick={() => setProducersActive(Array.from(selectedIds), true)}>
                <ToggleRight className="h-4 w-4 mr-2" /> Activer
              </Button>
              <Button size="sm" variant="outline" disabled={bulkUpdating} onClick={() => setProducersActive(Array.from(selectedIds), false)}>
                <ToggleLeft className="h-4 w-4 mr-2" /> Désactiver
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>Annuler la sélection</Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Chargement...</p>
          ) : (
            <div className="max-h-[70vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allVisibleSelected}
                        onCheckedChange={toggleSelectAllVisible}
                        aria-label="Tout sélectionner"
                      />
                    </TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Commentaire</TableHead>
                    <SortableHeader column="nom" label="Nom" sortConfig={sortConfig} onToggle={toggleSort} />
                    <SortableHeader column="prenom" label="Prénom" sortConfig={sortConfig} onToggle={toggleSort} />
                    <SortableHeader column="sexe" label="Sexe" sortConfig={sortConfig} onToggle={toggleSort} />
                    <SortableHeader column="section" label="Section" sortConfig={sortConfig} onToggle={toggleSort} />
                    <SortableHeader column="plantation_code" label="Code plantation" sortConfig={sortConfig} onToggle={toggleSort} />
                    <SortableHeader column="carte_ccc" label="Carte CCC" sortConfig={sortConfig} onToggle={toggleSort} />
                    <SortableHeader column="delivery_potential" label="Potentiel initial (kg)" sortConfig={sortConfig} onToggle={toggleSort} />
                    <SortableHeader column="remaining_potential" label="Potentiel restant (kg)" sortConfig={sortConfig} onToggle={toggleSort} />
                    <SortableHeader column="cooperative" label="Registre" sortConfig={sortConfig} onToggle={toggleSort} />
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={13} className="text-center text-muted-foreground">
                        Aucun producteur trouvé
                      </TableCell>
                    </TableRow>
                  ) : (
                    visibleRows.map((p) => (
                      <TableRow key={p.id} className={p.is_active === false || disabledSections.has(sectionKey(p.registre_id, p.section)) ? "opacity-50" : ""}>
                        <TableCell>
                          <Checkbox
                            checked={selectedIds.has(p.id)}
                            onCheckedChange={() => toggleSelect(p.id)}
                            aria-label={`Sélectionner ${p.full_name}`}
                          />
                        </TableCell>
                        <TableCell>
                          {p.is_active === false ? (
                            <Badge variant="destructive" className="text-xs">Inactif</Badge>
                          ) : disabledSections.has(sectionKey(p.registre_id, p.section)) ? (
                            <Badge variant="secondary" className="text-xs">Section off</Badge>
                          ) : (
                            <Badge variant="default" className="text-xs bg-green-600">Actif</Badge>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[220px] truncate text-xs" title={p.commentaire || ""}>{p.commentaire || "—"}</TableCell>
                        <TableCell className="font-medium">{p.nom || p.full_name}</TableCell>
                        <TableCell>{p.prenom || "—"}</TableCell>
                        <TableCell>{p.sexe || "—"}</TableCell>
                        <TableCell>{p.section}</TableCell>
                        <TableCell className="font-mono text-xs">{p.plantation_code}</TableCell>
                        <TableCell className="font-mono text-xs">{p.carte_ccc || "—"}</TableCell>
                        <TableCell>{Number(p.delivery_potential).toLocaleString("fr-FR")}</TableCell>
                        <TableCell>{Number(p.remaining_potential).toLocaleString("fr-FR")}</TableCell>
                        <TableCell>{p.cooperative}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" onClick={() => navigate(`/producteurs/${p.id}`)} title="Fiche complète">
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={bulkUpdating}
                              onClick={() => setProducersActive([p.id], p.is_active === false)}
                              title={p.is_active === false ? "Activer" : "Désactiver"}
                            >
                              {p.is_active === false ? <ToggleLeft className="h-4 w-4" /> : <ToggleRight className="h-4 w-4 text-green-600" />}
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => openEdit(p)} title="Modifier">
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => setDeleteProducer(p)} title="Supprimer" className="text-destructive hover:text-destructive">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              {visibleCount < filtered.length && (
                <div className="flex justify-center py-4">
                  <Button variant="outline" size="sm" onClick={() => setVisibleCount((c) => c + ROWS_STEP)}>
                    Afficher plus ({filtered.length - visibleCount} restants)
                  </Button>
                </div>
              )}
            </div>


          )}
        </CardContent>
      </Card>

      {/* Import / Update Dialog */}
      <Dialog open={!!importMode} onOpenChange={(o) => { if (!o && updateSession && importMode === "update") return; if (!o) setImportMode(null); }}>
        <DialogContent
          className="max-w-4xl max-h-[90vh] overflow-auto"
          onEscapeKeyDown={(e) => { if (updateSession && importMode === "update") e.preventDefault(); }}
          onPointerDownOutside={(e) => { if (updateSession && importMode === "update") e.preventDefault(); }}
          onInteractOutside={(e) => { if (updateSession && importMode === "update") e.preventDefault(); }}
        >
          <DialogHeader>
            <DialogTitle>
              {importMode === "insert" ? "Importer des producteurs" : "Mettre à jour les producteurs"}
            </DialogTitle>
            <DialogDescription>
              {importMode === "insert"
                ? "Ajoutez de nouveaux producteurs depuis un fichier Excel. Les codes plantation existants seront ignorés."
                : "Téléversez un fichier Excel pour mettre à jour les données. Les producteurs avec un code plantation existant seront écrasés par les nouvelles données."}
            </DialogDescription>
          </DialogHeader>

          {importMode === "update" && updateSession && (
            <div className="border border-primary/50 rounded-lg p-4 bg-primary/5 space-y-2">
              <p className="text-sm font-medium">🔒 Mise à jour en cours — page verrouillée</p>
              <p className="text-sm text-muted-foreground">
                Fichier attendu : <span className="font-mono font-semibold text-foreground">{updateSession.fileName}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Modifiez ce fichier sans le renommer ni ajouter de colonne, puis importez-le ci-dessous.
              </p>
              <Button variant="outline" size="sm" onClick={() => { setUpdateSession(null); setImportMode(null); }}>
                Annuler la mise à jour
              </Button>
            </div>
          )}

          {/* Export existing data before update */}
          {importMode === "update" && !updateSession && producers.length > 0 && (
            <div className="border rounded-lg p-4 bg-muted/30 space-y-3">
              <p className="text-sm font-medium">📥 Exporter les données actuelles avant la mise à jour</p>
              <div className="flex items-center gap-2 flex-wrap">
                <Select value={exportCoopForUpdate} onValueChange={setExportCoopForUpdate}>
                  <SelectTrigger className="w-56">
                    <SelectValue placeholder="Tous les registres" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les registres</SelectItem>
                    {cooperatives.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={() => handleExportProducers(exportCoopForUpdate, true)}>
                  <Download className="h-4 w-4 mr-2" />
                  Exporter
                </Button>
              </div>
            </div>
          )}

          {/* Drop zone */}
          <div
            className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
              dragOver ? "border-primary bg-primary/5" : "border-border"
            }`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
          >
            <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground mb-2">
              Glissez-déposez un fichier Excel ici, ou
            </p>
            <label>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={onFileSelect} className="hidden" />
              <Button variant="outline" size="sm" asChild>
                <span className="cursor-pointer">
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  Sélectionner un fichier
                </span>
              </Button>
            </label>
            {importFile && <p className="mt-2 text-sm font-medium">{importFile.name}</p>}
          </div>

          {/* Summary */}
          {importReport && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              <div className="rounded-md border p-2 text-center">
                <p className="text-xs text-muted-foreground">Total analysées</p>
                <p className="text-lg font-semibold">{importReport.totalRows}</p>
              </div>
              <div className="rounded-md border p-2 text-center bg-green-50 dark:bg-green-950/20">
                <p className="text-xs text-muted-foreground">Valides</p>
                <p className="text-lg font-semibold text-green-700 dark:text-green-400">{importReport.validRows}</p>
              </div>
              <div className="rounded-md border p-2 text-center bg-red-50 dark:bg-red-950/20">
                <p className="text-xs text-muted-foreground">Rejetées</p>
                <p className="text-lg font-semibold text-red-700 dark:text-red-400">{importReport.rejectedRows}</p>
              </div>
              <div className="rounded-md border p-2 text-center bg-amber-50 dark:bg-amber-950/20">
                <p className="text-xs text-muted-foreground">Avertissements</p>
                <p className="text-lg font-semibold text-amber-700 dark:text-amber-400">{importReport.warnings}</p>
              </div>
              <div className="rounded-md border p-2 text-center bg-red-50 dark:bg-red-950/20">
                <p className="text-xs text-muted-foreground">Bloquantes</p>
                <p className="text-lg font-semibold text-red-700 dark:text-red-400">{importReport.blockingErrors}</p>
              </div>
            </div>
          )}

          {/* No errors: success message */}
          {importReport && importErrors.length === 0 && parsedRows.length > 0 && (
            <div className="border border-green-500/40 bg-green-50 dark:bg-green-950/20 rounded-lg p-3 flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <p className="text-sm text-green-700 dark:text-green-400">
                Aucune erreur détectée. Le fichier est prêt à être importé.
              </p>
            </div>
          )}

          {/* Errors — detailed report */}
          {importErrors.length > 0 && (
            <div className="border border-destructive rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-medium text-destructive flex items-center gap-2">
                  <AlertCircle className="h-4 w-4" />
                  {importErrors.length} erreur(s) détectée(s)
                </p>
                <Button size="sm" variant="outline" onClick={() => downloadErrorReport(importErrors)}>
                  <Download className="h-4 w-4 mr-2" />
                  Télécharger le rapport
                </Button>
              </div>
              <div className="max-h-64 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14">Ligne</TableHead>
                      <TableHead>Colonne</TableHead>
                      <TableHead>Valeur trouvée</TableHead>
                      <TableHead>Cause</TableHead>
                      <TableHead>Valeur attendue</TableHead>
                      <TableHead>Action recommandée</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {importErrors.slice(0, 200).map((e, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-xs">{e.row}</TableCell>
                        <TableCell className="text-xs">{e.column || "—"}</TableCell>
                        <TableCell className="text-xs font-mono max-w-32 truncate" title={e.value}>{e.value || "—"}</TableCell>
                        <TableCell className="text-xs text-destructive">{e.cause}</TableCell>
                        <TableCell className="text-xs">{e.expected || "—"}</TableCell>
                        <TableCell className="text-xs">{e.action || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {importErrors.length > 200 && (
                  <p className="text-xs text-muted-foreground text-center mt-2">
                    ... et {importErrors.length - 200} autres erreur(s) (télécharger le rapport pour la liste complète)
                  </p>
                )}
              </div>
            </div>
          )}


          {/* Preview */}
          {parsedRows.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-accent" />
                  <strong>{parsedRows.length}</strong> producteur(s) prêt(s)
                </p>
                <Button onClick={confirmImport} disabled={importing || importDone} size="sm">
                  {importing ? "Traitement..." : importDone ? "Terminé ✓" : importMode === "insert" ? "Confirmer l'importation" : "Confirmer la mise à jour"}
                </Button>
              </div>
              <div className="max-h-60 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nom</TableHead>
                      <TableHead>Prénom</TableHead>
                      <TableHead>Section</TableHead>
                      <TableHead>Code plantation</TableHead>
                      <TableHead>Carte CCC</TableHead>
                      <TableHead>Potentiel (kg)</TableHead>
                      <TableHead>Registre</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsedRows.slice(0, 100).map((r, i) => (
                      <TableRow key={i}>
                        <TableCell>{r.nom}</TableCell>
                        <TableCell>{r.prenom || "—"}</TableCell>
                        <TableCell>{r.section}</TableCell>
                        <TableCell className="font-mono text-xs">{r.plantation_code}</TableCell>
                        <TableCell className="font-mono text-xs">{r.carte_ccc || "—"}</TableCell>
                        <TableCell>{r.delivery_potential.toLocaleString("fr-FR")}</TableCell>
                        <TableCell>{r.cooperative}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {parsedRows.length > 100 && (
                  <p className="text-xs text-muted-foreground mt-1 text-center">
                    ... et {parsedRows.length - 100} autres lignes
                  </p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog open={!!detailProducer} onOpenChange={() => setDetailProducer(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Détails du producteur</DialogTitle>
            <DialogDescription>Informations complètes du producteur</DialogDescription>
          </DialogHeader>
          {detailProducer && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><span className="text-muted-foreground">Nom :</span> <strong>{detailProducer.nom || detailProducer.full_name}</strong></div>
              <div><span className="text-muted-foreground">Prénom :</span> <strong>{detailProducer.prenom || "—"}</strong></div>
              <div><span className="text-muted-foreground">Sexe :</span> <strong>{detailProducer.sexe || "—"}</strong></div>
              <div><span className="text-muted-foreground">Section :</span> <strong>{detailProducer.section}</strong></div>
              <div><span className="text-muted-foreground">Registre :</span> <strong>{detailProducer.cooperative}</strong></div>
              <div><span className="text-muted-foreground">Code plantation :</span> <strong className="font-mono">{detailProducer.plantation_code}</strong></div>
              <div><span className="text-muted-foreground">Code producteur :</span> <strong>{detailProducer.producer_code || "—"}</strong></div>
              <div><span className="text-muted-foreground">N° producteur :</span> <strong>{detailProducer.producer_number || "—"}</strong></div>
              <div><span className="text-muted-foreground">CNI :</span> <strong>{detailProducer.national_id || "—"}</strong></div>
              <div><span className="text-muted-foreground">Carte CCC :</span> <strong className="font-mono">{detailProducer.carte_ccc || "—"}</strong></div>
              <div><span className="text-muted-foreground">Potentiel initial :</span> <strong>{Number(detailProducer.delivery_potential).toLocaleString("fr-FR")} kg</strong></div>
              <div><span className="text-muted-foreground">Potentiel restant :</span> <strong>{Number(detailProducer.remaining_potential).toLocaleString("fr-FR")} kg</strong></div>
              <div><span className="text-muted-foreground">Surface cacao :</span> <strong>{detailProducer.total_cocoa_area || "—"}</strong></div>
              <div><span className="text-muted-foreground">Nb parcelles :</span> <strong>{detailProducer.num_plots || "—"}</strong></div>
              <div><span className="text-muted-foreground">Surface plantation :</span> <strong>{detailProducer.plantation_area || "—"}</strong></div>
              <div><span className="text-muted-foreground">Latitude :</span> <strong>{detailProducer.latitude || "—"}</strong></div>
              <div><span className="text-muted-foreground">Longitude :</span> <strong>{detailProducer.longitude || "—"}</strong></div>
              <div><span className="text-muted-foreground">Nombre d'hommes :</span> <strong>{detailProducer.num_men ?? "—"}</strong></div>
              <div><span className="text-muted-foreground">Nombre de femmes :</span> <strong>{detailProducer.num_women ?? "—"}</strong></div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editProducer} onOpenChange={() => setEditProducer(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifier le producteur</DialogTitle>
            <DialogDescription>Modifiez les informations du producteur</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Nom</Label>
                <Input value={editForm.nom || ""} onChange={(e) => setEditForm({ ...editForm, nom: e.target.value })} placeholder="ex : KOUASSI" />
              </div>
              <div>
                <Label>Prénom</Label>
                <Input value={editForm.prenom || ""} onChange={(e) => setEditForm({ ...editForm, prenom: e.target.value })} placeholder="ex : Jean Pierre" />
              </div>
            </div>
            <div>
              <Label>Carte CCC</Label>
              <Input inputMode="text" value={editForm.carte_ccc || ""} onChange={(e) => setEditForm({ ...editForm, carte_ccc: e.target.value })} placeholder="ex : 00123456" />
            </div>
            <div className="space-y-2">
              <Label>Commentaire</Label>
              <Textarea value={editForm.commentaire || ""} maxLength={1000} onChange={(e) => setEditForm({ ...editForm, commentaire: e.target.value })} placeholder="Commentaire facultatif" />
            </div>
            <div>
              <Label>Sexe</Label>
              <Select value={editForm.sexe || ""} onValueChange={(v) => setEditForm({ ...editForm, sexe: v })}>
                <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="M">Masculin</SelectItem>
                  <SelectItem value="F">Féminin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Section</Label>
              <Input value={editForm.section || ""} onChange={(e) => setEditForm({ ...editForm, section: e.target.value })} />
            </div>
            <div>
              <Label>Registre</Label>
              <Input value={editProducer?.cooperative || ""} disabled readOnly />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Potentiel initial (kg)</Label>
                <Input type="number" value={editForm.delivery_potential || 0} onChange={(e) => setEditForm({ ...editForm, delivery_potential: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Potentiel restant (kg)</Label>
                <Input type="number" value={editForm.remaining_potential || 0} onChange={(e) => setEditForm({ ...editForm, remaining_potential: Number(e.target.value) })} />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label>Producteur actif</Label>
              <Switch
                checked={editForm.is_active !== false}
                onCheckedChange={(checked) => setEditForm({ ...editForm, is_active: checked })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditProducer(null)}>Annuler</Button>
            <Button onClick={handleSaveEdit} disabled={saving}>{saving ? "Enregistrement..." : "Enregistrer"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={!!deleteProducer} onOpenChange={() => setDeleteProducer(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer le producteur</DialogTitle>
            <DialogDescription>Cette action est irréversible.</DialogDescription>
          </DialogHeader>
          <p className="text-sm">Voulez-vous vraiment supprimer <strong>{deleteProducer?.full_name}</strong> ?</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteProducer(null)}>Annuler</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={saving}>{saving ? "Suppression..." : "Supprimer"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
