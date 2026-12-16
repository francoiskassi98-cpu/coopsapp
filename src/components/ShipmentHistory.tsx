import { useCallback, useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw, History } from "lucide-react";
import { toast } from "sonner";
import { useSortableTable, SortableHeader, type SortValue } from "@/hooks/useSortableTable";
import { fetchAllPages, type PaginatedQuery } from "@/lib/database-utils";
import { useDebounce } from "@/hooks/useDebounce";
import { useCampaignLabels } from "@/hooks/useCampaign";
import { useCampaignRegistres } from "@/hooks/useCampaignRegistres";
import { normalizeCampaign } from "@/lib/campaign";

const ROWS_STEP = 100;

interface HistoryShipment {
  id: string;
  connaissement: string | null;
  lot_number: string | null;
  project: string | null;
  destination: string | null;
  total_weight: number | null;
  total_bags: number | null;
  created_at: string;
  zone: string | null;
  campaign_label: string | null;
  partners?: { name: string | null } | null;
  registres?: { name: string | null } | null;
}

export default function ShipmentHistory() {
  const [shipments, setShipments] = useState<HistoryShipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCoop, setSelectedCoop] = useState("all");
  const { labels, activeCampaign } = useCampaignLabels();
  const [campaignFilter, setCampaignFilter] = useState(activeCampaign);
  const { registres: campaignRegistres } = useCampaignRegistres(campaignFilter);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const shipmentsData = await fetchAllPages<HistoryShipment>(
        supabase
          .from("shipments")
          .select("id, connaissement, lot_number, project, destination, total_weight, total_bags, created_at, zone, campaign_label, partners(name), registres(name)")
          .is("deleted_at", null)
          .order("created_at", { ascending: false }) as unknown as PaginatedQuery
      );
      setShipments(shipmentsData);
    } catch (e) {
      console.error(e);
      toast.error("Erreur lors du chargement");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Rafraîchit la liste après l'enregistrement d'un nouveau chargement.
  useEffect(() => {
    const handler = () => { void loadData(); };
    window.addEventListener("shipment:saved", handler);
    return () => window.removeEventListener("shipment:saved", handler);
  }, [loadData]);

  const { sortConfig, toggleSort, sortData } = useSortableTable();

  const debouncedSearch = useDebounce(search, 250);
  const [visibleCount, setVisibleCount] = useState(ROWS_STEP);

  /** Chargements de la campagne sélectionnée (source des filtres registre). */
  const campaignShipments = useMemo(
    () => shipments.filter((s) => normalizeCampaign(s.campaign_label) === campaignFilter),
    [shipments, campaignFilter]
  );

  /**
   * Tous les registres accessibles de la campagne, même sans chargement actif,
   * complétés par ceux portés par les chargements affichés.
   */
  const registreOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...campaignRegistres.map((r) => r.name),
          ...campaignShipments.map((s) => s.registres?.name || s.zone || ""),
        ].filter(Boolean))
      ).sort((a, b) => a.localeCompare(b, "fr")),
    [campaignRegistres, campaignShipments]
  );

  // Un registre absent de la campagne sélectionnée revient à « Tous les registres ».
  useEffect(() => {
    if (selectedCoop !== "all" && !registreOptions.includes(selectedCoop)) setSelectedCoop("all");
  }, [registreOptions, selectedCoop]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const base = campaignShipments.filter((s) => {
      const coopName = s.registres?.name || s.zone || "";
      const matchesCoop = selectedCoop === "all" || coopName === selectedCoop;
      const matchesSearch =
        !q ||
        s.connaissement?.toLowerCase().includes(q) ||
        s.partners?.name?.toLowerCase().includes(q) ||
        coopName.toLowerCase().includes(q);
      return matchesCoop && matchesSearch;
    });
    return sortData(base, (item, col): SortValue => {
      if (col === "total_weight" || col === "total_bags") return Number(item[col as "total_weight" | "total_bags"]);
      if (col === "partner") return item.partners?.name || "";
      if (col === "cooperative") return item.registres?.name || item.zone || "";
      if (col === "created_at") return new Date(item.created_at).getTime();
      const v: unknown = (item as unknown as Record<string, unknown>)[col];
      if (v == null) return null;
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
      return String(v);
    });
  }, [campaignShipments, selectedCoop, debouncedSearch, sortData]);

  useEffect(() => {
    setVisibleCount(ROWS_STEP);
  }, [debouncedSearch, selectedCoop, campaignFilter, sortConfig]);

  const visibleRows = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <History className="h-5 w-5" /> Historique des chargements ({filtered.length})
          </CardTitle>
          <div className="flex items-center gap-2 flex-wrap">
            <Select value={campaignFilter} onValueChange={setCampaignFilter}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Campagne" />
              </SelectTrigger>
              <SelectContent>
                {labels.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                    {l === activeCampaign ? " (active)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedCoop} onValueChange={setSelectedCoop}>
              <SelectTrigger className="w-52">
                <SelectValue placeholder="Tous les registres" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les registres</SelectItem>
                {registreOptions.map((name) => (
                  <SelectItem key={name} value={name}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="Rechercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-48"
            />
            <Button variant="outline" size="sm" onClick={() => loadData()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground text-center py-8">Chargement...</p>
        ) : (
          <div className="max-h-[60vh] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableHeader column="connaissement" label="Connaissement" sortConfig={sortConfig} onToggle={toggleSort} />
                  <SortableHeader column="project" label="Projet" sortConfig={sortConfig} onToggle={toggleSort} />
                  <SortableHeader column="partner" label="Partenaire" sortConfig={sortConfig} onToggle={toggleSort} />
                  <SortableHeader column="cooperative" label="Registre" sortConfig={sortConfig} onToggle={toggleSort} />
                  <SortableHeader column="destination" label="Destination" sortConfig={sortConfig} onToggle={toggleSort} />
                  <SortableHeader column="total_weight" label="Poids (kg)" sortConfig={sortConfig} onToggle={toggleSort} />
                  <SortableHeader column="total_bags" label="Sacs" sortConfig={sortConfig} onToggle={toggleSort} />
                  <SortableHeader column="created_at" label="Date" sortConfig={sortConfig} onToggle={toggleSort} />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground">
                      Aucun chargement trouvé
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleRows.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.connaissement || "—"}</TableCell>
                      <TableCell>{s.project}</TableCell>
                      <TableCell>{s.partners?.name || "—"}</TableCell>
                      <TableCell>{s.registres?.name || s.zone || "—"}</TableCell>
                      <TableCell>{s.destination}</TableCell>
                      <TableCell>{Number(s.total_weight).toLocaleString("fr-FR")}</TableCell>
                      <TableCell>{s.total_bags}</TableCell>
                      <TableCell className="text-xs">{new Date(s.created_at).toLocaleDateString("fr-FR")}</TableCell>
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
  );
}
