import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Search, Download, Filter, X } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { usePermissions } from "@/hooks/usePermissions";

// Função SIMPLES para formatar data - SEM conversão de fuso horário
const formatDateSimple = (date: string | Date | null | undefined): string => {
  if (!date) return "";
  
  if (typeof date === 'string') {
    const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
  }
  
  if (date instanceof Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${day}/${month}/${year}`;
  }
  
  return "";
};

// Formatação com valores EXATOS e duas casas decimais
const formatCurrency = (value: number): string => {
  if (value === undefined || value === null) return "R$ 0,00";
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

const formatPoints = (value: number): string => {
  if (value === undefined || value === null) return "0";
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

const adjustDateToLocal = (dateString: string): Date => {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export default function Measurement() {
  const [, setLocation] = useLocation();
  const { canExportExcel } = usePermissions();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedArea, setSelectedArea] = useState("all");
  const [selectedDiscipline, setSelectedDiscipline] = useState("all");
  const [selectedTipo, setSelectedTipo] = useState("all");
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [isExporting, setIsExporting] = useState(false);

  const utils = trpc.useUtils();

  const { data: areas } = trpc.measurement.getAreas.useQuery();
  const { data: disciplines } = trpc.measurement.getDisciplines.useQuery();
  const { data: tipos } = trpc.measurement.getTipos.useQuery();

  const { data: measurementData, isLoading, error, refetch } = trpc.measurement.getMeasurementData.useQuery({
    startDate: dateRange.start ? adjustDateToLocal(dateRange.start) : undefined,
    endDate: dateRange.end ? adjustDateToLocal(dateRange.end) : undefined,
    area: selectedArea === "all" ? undefined : selectedArea,
    discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
    tipo: selectedTipo === "all" ? undefined : selectedTipo,
    search: searchTerm || undefined,
    page: 1,
    limit: 50000,
  });

  useEffect(() => {
    if (error && error.message?.includes("Nenhum projeto")) {
      setLocation("/admin");
    }
  }, [error, setLocation]);

  const applyFilters = () => {
    refetch();
  };

  const clearFilters = () => {
    setSearchTerm("");
    setSelectedArea("all");
    setSelectedDiscipline("all");
    setSelectedTipo("all");
    setDateRange({ start: "", end: "" });
    refetch();
  };

  const hasActiveFilters = selectedArea !== "all" || selectedDiscipline !== "all" || selectedTipo !== "all" || searchTerm !== "" || dateRange.start !== "" || dateRange.end !== "";

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const allData = await utils.measurement.getMeasurementData.fetch({
        startDate: dateRange.start ? adjustDateToLocal(dateRange.start) : undefined,
        endDate: dateRange.end ? adjustDateToLocal(dateRange.end) : undefined,
        area: selectedArea === "all" ? undefined : selectedArea,
        discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
        tipo: selectedTipo === "all" ? undefined : selectedTipo,
        search: searchTerm || undefined,
        page: 1,
        limit: 50000,
      });

      if (!allData?.data || allData.data.length === 0) {
        toast.error("Nenhum dado para exportar");
        setIsExporting(false);
        return;
      }

      const exportData = allData.data.map(item => ({
        "Activity ID": item.activityId,
        "Área": item.area || "-",
        "Disciplina": item.disciplineName || item.discipline,
        "Tipo": item.tipo || "-",
        "Activity Name": item.activityName,
        "Data Início": item.startDate ? formatDateSimple(item.startDate) : "",
        "Data Término": item.endDate ? formatDateSimple(item.endDate) : "",
        "Pontos Orçados": item.budgetedPoints,
        "Pontos Realizados": item.actualPoints,
        "Avanço Físico (%)": item.physicalCompletePct,
        "Valor Total": item.totalValue,
        "Valor Realizado": item.actualValue,
        "Valor a Realizar": item.remainingValue,
        "Financeiro EAP": item.eapFinancialValue || 0,
        "Status": item.statusCode || "Em andamento",
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Medicao");
      
      const maxWidth = 25;
      worksheet["!cols"] = Object.keys(exportData[0]).map(() => ({ wch: maxWidth }));
      
      XLSX.writeFile(workbook, `medicao_${format(new Date(), "yyyy-MM-dd")}.xlsx`);
      toast.success("Excel exportado com sucesso!");
    } catch (err) {
      console.error("Erro ao exportar:", err);
      toast.error("Erro ao exportar dados");
    } finally {
      setIsExporting(false);
    }
  };

  const summary = measurementData?.summary;
  const activities = measurementData?.data || [];

  const getRowClassName = (item: any) => {
    const baseClass = "hover:bg-gray-50 transition-colors";
    if (item.hasPhysicalWithoutFinancial) {
      return `${baseClass} bg-yellow-50 hover:bg-yellow-100`;
    }
    if (item.hasFinancialWithoutPhysical) {
      return `${baseClass} bg-blue-50 hover:bg-blue-100`;
    }
    return baseClass;
  };

  const getDisciplineName = (discipline: any): string => {
    if (!discipline) return "-";
    if (typeof discipline === 'string') return discipline;
    if (typeof discipline === 'object' && discipline.name) return discipline.name;
    if (typeof discipline === 'object' && discipline.code) return discipline.code;
    return String(discipline);
  };

  const getDisciplineCode = (discipline: any): string => {
    if (!discipline) return "";
    if (typeof discipline === 'string') return discipline;
    if (typeof discipline === 'object' && discipline.code) return discipline.code;
    return String(discipline);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-full mx-auto space-y-6">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Medição</h1>
            <p className="text-gray-600 mt-1">Acompanhamento de atividades para medição</p>
          </div>
          <div className="flex gap-2">
            {canExportExcel && (
              <Button variant="outline" onClick={handleExportExcel} disabled={isExporting}>
                <Download className="w-4 h-4 mr-2" />
                {isExporting ? "Exportando..." : "Exportar Excel"}
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Total de Atividades</p>
                <p className="text-2xl font-bold text-blue-600">{summary?.totalActivities || 0}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Pontos Orçados</p>
                <p className="text-2xl font-bold text-purple-600">{formatPoints(summary?.totalBudgetedPoints || 0)}</p>
                <p className="text-xs text-gray-400 mt-1">{formatCurrency(summary?.totalBudgetedValue || 0)}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Pontos Realizados</p>
                <p className="text-2xl font-bold text-green-600">{formatPoints(summary?.totalActualPoints || 0)}</p>
                <p className="text-xs text-gray-400 mt-1">{formatCurrency(summary?.totalActualValue || 0)}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Financeiro EAP</p>
                <p className="text-2xl font-bold text-indigo-600">{formatCurrency(summary?.totalEAPValue || 0)}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Avanço Físico</p>
                <p className="text-2xl font-bold text-orange-600">{summary?.overallProgress?.toFixed(1) || 0}%</p>
                <div className="w-full bg-gray-200 rounded-full h-1 mt-2">
                  <div className="bg-orange-600 h-1 rounded-full" style={{ width: `${Math.min(100, summary?.overallProgress || 0)}%` }} />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Valor a Realizar</p>
                <p className="text-2xl font-bold text-red-500">{formatCurrency((summary?.totalBudgetedValue || 0) - (summary?.totalActualValue || 0))}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
              <div>
                <Label className="font-medium">Pesquisar</Label>
                <div className="relative mt-1">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    type="text"
                    placeholder="Activity ID ou Nome..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              {areas && areas.length > 0 && (
                <div>
                  <Label className="font-medium">Área</Label>
                  <Select value={selectedArea} onValueChange={setSelectedArea}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as Áreas</SelectItem>
                      {areas.map((a: string) => (
                        <SelectItem key={a} value={a}>{a}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {disciplines && disciplines.length > 0 && (
                <div>
                  <Label className="font-medium">Disciplina</Label>
                  <Select value={selectedDiscipline} onValueChange={setSelectedDiscipline}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as Disciplinas</SelectItem>
                      {disciplines.map((d: any) => {
                        const code = getDisciplineCode(d);
                        const name = getDisciplineName(d);
                        return (
                          <SelectItem key={code} value={code}>
                            {name.length > 25 ? name.substring(0, 25) + "..." : name}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {tipos && tipos.length > 0 && (
                <div>
                  <Label className="font-medium">Tipo</Label>
                  <Select value={selectedTipo} onValueChange={setSelectedTipo}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os Tipos</SelectItem>
                      {tipos.map((t: string) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div>
                <Label className="font-medium">Data Início</Label>
                <Input
                  type="date"
                  value={dateRange.start}
                  onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="font-medium">Data Término</Label>
                <Input
                  type="date"
                  value={dateRange.end}
                  onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                  className="mt-1"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <Button onClick={applyFilters}>
                <Filter className="w-4 h-4 mr-2" />
                Aplicar Filtros
              </Button>
              {hasActiveFilters && (
                <Button variant="outline" onClick={clearFilters}>
                  <X className="w-4 h-4 mr-2" />
                  Limpar
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Atividades para Medição</CardTitle>
            <CardDescription>
              Lista de atividades com informações de planejado, realizado e financeiro EAP
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <div className="min-w-[1200px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50">
                    <TableHead className="w-[120px] sticky left-0 bg-gray-50">Activity ID</TableHead>
                    <TableHead className="w-[100px]">Área</TableHead>
                    <TableHead className="w-[150px]">Disciplina</TableHead>
                    <TableHead className="w-[100px]">Tipo</TableHead>
                    <TableHead className="min-w-[200px]">Activity Name</TableHead>
                    <TableHead className="w-[100px]">Período</TableHead>
                    <TableHead className="text-right w-[100px]">Pontos</TableHead>
                    <TableHead className="text-right w-[80px]">Avanço</TableHead>
                    <TableHead className="text-right w-[150px]">Valores</TableHead>
                    <TableHead className="text-right w-[150px]">Financeiro EAP</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-8 text-gray-500">
                        Carregando...
                      </TableCell>
                    </TableRow>
                  ) : activities.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-8 text-gray-500">
                        Nenhuma atividade encontrada
                      </TableCell>
                    </TableRow>
                  ) : (
                    activities.map((item: any) => (
                      <TableRow key={item.id} className={getRowClassName(item)}>
                        <TableCell className="font-mono text-xs sticky left-0 bg-white whitespace-nowrap">
                          {item.activityId}
                          {item.hasPhysicalWithoutFinancial && <span className="ml-1 text-yellow-500" title="Executado sem pagamento">⚠️</span>}
                          {item.hasFinancialWithoutPhysical && <span className="ml-1 text-blue-500" title="Pago sem execução">💰</span>}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-gray-50 whitespace-nowrap">
                            {item.area || "-"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-blue-50 whitespace-normal break-words max-w-[140px]">
                            {getDisciplineName(item.disciplineName || item.discipline)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={`whitespace-nowrap ${
                            item.tipo === 'Marco' ? 'bg-purple-50 text-purple-700' :
                            item.tipo === 'Projeto' ? 'bg-green-50 text-green-700' :
                            item.tipo === 'Teste' ? 'bg-orange-50 text-orange-700' :
                            item.tipo === 'Inspeção' ? 'bg-cyan-50 text-cyan-700' :
                            'bg-gray-50'
                          }`}>
                            {item.tipo || "-"}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[200px]">
                          <div className="text-sm break-words whitespace-normal" title={item.activityName}>
                            {item.activityName.length > 60 ? item.activityName.substring(0, 60) + "..." : item.activityName}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          {item.startDate ? formatDateSimple(item.startDate) : "-"}
                          <br />
                          {item.endDate ? formatDateSimple(item.endDate) : "-"}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="text-sm font-medium">{formatPoints(item.budgetedPoints)}</div>
                          <div className="text-xs text-green-600">Real: {formatPoints(item.actualPoints)}</div>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="text-lg font-bold text-blue-600">{item.physicalCompletePct.toFixed(1)}%</div>
                          <div className="w-full bg-gray-200 rounded-full h-1 mt-1 min-w-[50px]">
                            <div className="bg-blue-600 h-1 rounded-full" style={{ width: `${Math.min(100, item.physicalCompletePct)}%` }} />
                          </div>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="text-xs text-purple-600 font-medium">{formatCurrency(item.totalValue)}</div>
                          <div className="text-xs text-green-600">Real: {formatCurrency(item.actualValue)}</div>
                          <div className="text-xs text-orange-600">Rest: {formatCurrency(item.remainingValue)}</div>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className={`text-sm font-medium ${item.eapFinancialValue > 0 ? 'text-indigo-600' : 'text-gray-400'}`}>
                            {formatCurrency(item.eapFinancialValue || 0)}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-4 justify-center text-sm flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-yellow-50 border border-yellow-200 rounded"></div>
            <span className="text-gray-600">⚠️ Executado sem pagamento</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-blue-50 border border-blue-200 rounded"></div>
            <span className="text-gray-600">💰 Pago sem execução</span>
          </div>
        </div>
      </div>
    </div>
  );
}