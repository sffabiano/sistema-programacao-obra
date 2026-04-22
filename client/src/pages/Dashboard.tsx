import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ComposedChart } from "recharts";
import { AlertCircle, Download, RefreshCw, Filter, X } from "lucide-react";
import { format, subDays, startOfDay } from "date-fns";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/usePermissions";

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
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
};

// Função para formatar data - SEM conversão de fuso
const formatDateSimple = (dateValue: string | Date | null | undefined): string => {
  if (!dateValue) return "N/A";
  
  if (typeof dateValue === 'string') {
    const match = dateValue.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
  }
  
  if (dateValue instanceof Date) {
    const year = dateValue.getFullYear();
    const month = String(dateValue.getMonth() + 1).padStart(2, '0');
    const day = String(dateValue.getDate()).padStart(2, '0');
    return `${day}/${month}/${year}`;
  }
  
  return "N/A";
};

export default function Dashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { canExportExcel } = usePermissions();
  
  // Data inicial: 1 ano atrás (para capturar todas as atividades)
  const [dateRange, setDateRange] = useState({ 
    start: startOfDay(subDays(new Date(), 365)), 
    end: startOfDay(new Date()) 
  });
  const [weekRange, setWeekRange] = useState({ start: 1, end: 52 });
  const [selectedArea, setSelectedArea] = useState("all");
  const [selectedDiscipline, setSelectedDiscipline] = useState("all");
  const [selectedTipo, setSelectedTipo] = useState("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { data: areas } = trpc.dashboard.getAreas.useQuery();
  const { data: disciplines } = trpc.dashboard.getDisciplines.useQuery();
  const { data: tipos } = trpc.dashboard.getTipos.useQuery();

  // Curva S - Avanço Físico
  const { data: sCurveData, isLoading: sCurveLoading, error: sCurveError, refetch: refetchSCurve } = trpc.dashboard.getSCurveData.useQuery(
    { 
      startDate: dateRange.start, 
      endDate: dateRange.end, 
      area: selectedArea === "all" ? undefined : selectedArea,
      discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
      tipo: selectedTipo === "all" ? undefined : selectedTipo,
    },
    { retry: false }
  );

  // Curva S - Avanço Financeiro
  const { data: financialCurveData, refetch: refetchFinancialCurve } = trpc.dashboard.getFinancialCurveData.useQuery(
    { 
      startDate: dateRange.start, 
      endDate: dateRange.end, 
      area: selectedArea === "all" ? undefined : selectedArea,
      discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
      tipo: selectedTipo === "all" ? undefined : selectedTipo,
    },
    { retry: false }
  );

  const { data: summary, refetch: refetchSummary } = trpc.dashboard.getExecutiveSummary.useQuery({
    area: selectedArea === "all" ? undefined : selectedArea,
    discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
    tipo: selectedTipo === "all" ? undefined : selectedTipo,
  });
  
  // Acumulado por Semana
  const { data: acumuladoData, refetch: refetchAcumulado } = trpc.dashboard.getRundown.useQuery({
    startWeek: weekRange.start,
    endWeek: weekRange.end,
    area: selectedArea === "all" ? undefined : selectedArea,
    discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
    tipo: selectedTipo === "all" ? undefined : selectedTipo,
  });

  useEffect(() => {
    if (sCurveError && sCurveError.message?.includes("Nenhum projeto")) {
      setLocation("/admin");
    }
  }, [sCurveError, setLocation]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([refetchSCurve(), refetchFinancialCurve(), refetchSummary(), refetchAcumulado()]);
    setIsRefreshing(false);
    toast.success("Dados atualizados");
  };

  const handleExportCSV = () => {
    if (!sCurveData?.data) {
      toast.error("Nenhum dado para exportar");
      return;
    }
    const exportData = sCurveData.data.map(point => ({
      "Data": point.dateStr,
      "Pontos Planejados": formatPoints(point.plannedPoints),
      "Pontos Realizados": formatPoints(point.actualPoints),
    }));
    const csvContent = exportData.map(row => Object.values(row).join(",")).join("\n");
    const headers = Object.keys(exportData[0]).join(",");
    const blob = new Blob([`${headers}\n${csvContent}`], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `curva_s_${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exportado com sucesso");
  };

  const clearFilters = () => {
    setSelectedArea("all");
    setSelectedDiscipline("all");
    setSelectedTipo("all");
  };

  const hasActiveFilters = selectedArea !== "all" || selectedDiscipline !== "all" || selectedTipo !== "all";

  if (sCurveLoading) {
    return <div className="flex items-center justify-center min-h-screen"><div className="text-lg">Carregando dados...</div></div>;
  }

  // Dados para o gráfico de Curva S Física
  const physicalChartData = sCurveData?.data || [];

  // Dados para o gráfico de Curva S Financeira
  const financialChartData = financialCurveData?.data || [];

  // Dados para o gráfico Acumulado por Semana
  const acumuladoChartData = acumuladoData || [];

  const actualPoints = summary?.currentStatus?.totalActualPoints || 0;
  const budgetedPoints = summary?.currentStatus?.totalBudgetedPoints || 1;
  const overallProgress = (actualPoints / budgetedPoints) * 100;

  const actualFinancial = summary?.currentStatus?.totalActualValue || 0;
  const budgetedFinancial = summary?.contractConfig?.totalValue || 1;
  const financialProgress = (actualFinancial / budgetedFinancial) * 100;

  console.log("[Dashboard] Dados Físicos - Budgeted:", budgetedPoints, "Actual:", actualPoints);
  console.log("[Dashboard] Dados Financeiros - Planejado:", budgetedFinancial, "Realizado:", actualFinancial);
  console.log("[Dashboard] Curva Física dados:", physicalChartData.length);
  console.log("[Dashboard] Curva Financeira dados:", financialChartData.length);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-600 mt-1">Acompanhamento de avanço físico e financeiro do projeto</p>
          </div>
          <div className="flex gap-2">
            {canExportExcel && (
              <Button variant="outline" onClick={handleExportCSV} disabled={!sCurveData}>
                <Download className="w-4 h-4 mr-2" /> Exportar CSV
              </Button>
            )}
            <Button variant="outline" onClick={handleRefresh} disabled={isRefreshing}>
              <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? "animate-spin" : ""}`} /> Atualizar
            </Button>
          </div>
        </div>

        {/* Filtros */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4 flex-wrap">
              <Filter className="w-4 h-4 text-gray-500" />
              {areas && areas.length > 0 && (
                <div className="min-w-[180px]">
                  <Label className="font-medium text-sm">Área:</Label>
                  <Select value={selectedArea} onValueChange={setSelectedArea}>
                    <SelectTrigger>
                      <SelectValue placeholder="Todas as Áreas" />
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
                <div className="min-w-[200px]">
                  <Label className="font-medium text-sm">Disciplina:</Label>
                  <Select value={selectedDiscipline} onValueChange={setSelectedDiscipline}>
                    <SelectTrigger>
                      <SelectValue placeholder="Todas as Disciplinas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as Disciplinas</SelectItem>
                      {disciplines.map((d: string) => (
                        <SelectItem key={d} value={d}>{d}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {tipos && tipos.length > 0 && (
                <div className="min-w-[180px]">
                  <Label className="font-medium text-sm">Tipo:</Label>
                  <Select value={selectedTipo} onValueChange={setSelectedTipo}>
                    <SelectTrigger>
                      <SelectValue placeholder="Todos os Tipos" />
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
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="mt-6">
                  <X className="w-4 h-4 mr-1" />
                  Limpar Filtros
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* KPIs - 4 cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Avanço Físico</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-purple-600">{overallProgress.toFixed(1)}%</div>
              <p className="text-xs text-gray-500 mt-2">{formatPoints(actualPoints)} / {formatPoints(budgetedPoints)} pontos</p>
              <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                <div className="bg-purple-600 h-2 rounded-full" style={{ width: `${Math.min(100, overallProgress)}%` }} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Avanço Financeiro</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{financialProgress.toFixed(1)}%</div>
              <p className="text-xs text-gray-500 mt-2">{formatCurrency(actualFinancial)} / {formatCurrency(budgetedFinancial)}</p>
              <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                <div className="bg-blue-600 h-2 rounded-full" style={{ width: `${Math.min(100, financialProgress)}%` }} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Valor Realizado - EAP</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(actualFinancial)}</div>
              <p className="text-xs text-gray-500 mt-2">de {formatCurrency(budgetedFinancial)}</p>
              <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                <div className="bg-green-600 h-2 rounded-full" style={{ width: `${Math.min(100, financialProgress)}%` }} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Status do Projeto</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{summary?.currentStatus?.completedTasks || 0}/{summary?.currentStatus?.totalTasks || 0}</div>
              <p className="text-xs text-gray-500 mt-2">atividades concluídas</p>
              <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                <div className="bg-orange-600 h-2 rounded-full" style={{ width: `${Math.min(100, summary?.currentStatus?.completionRate || 0)}%` }} />
              </div>
              <p className="text-xs text-gray-400 mt-1">Taxa: {summary?.currentStatus?.completionRate?.toFixed(1) || 0}%</p>
            </CardContent>
          </Card>
        </div>

        {/* Curva S - Avanço Físico e Financeiro lado a lado */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Curva S - Avanço Físico (Pontos Acumulados)</CardTitle>
              <CardDescription>Budgeted Nonlabor Units vs Actual Nonlabor Units - pontos acumulados</CardDescription>
            </CardHeader>
            <CardContent>
              {physicalChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={350}>
                  <ComposedChart data={physicalChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="dateStr" />
                    <YAxis label={{ value: "Pontos Acumulados", angle: -90, position: "insideLeft" }} />
                    <Tooltip formatter={(value: any) => formatPoints(value)} />
                    <Legend />
                    <Line type="monotone" dataKey="plannedPoints" stroke="#3b82f6" name="Pontos Planejados" dot={true} strokeWidth={2} />
                    <Line type="monotone" dataKey="actualPoints" stroke="#10b981" name="Pontos Realizados" dot={true} strokeWidth={2} />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-64 text-gray-500"><AlertCircle className="w-5 h-5 mr-2" /> Sem dados disponíveis para o período</div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Curva S - Avanço Financeiro (R$ Acumulado)</CardTitle>
              <CardDescription>Budgeted Nonlabor Units (R$) vs Valores Medidos (EAP) - valores acumulados</CardDescription>
            </CardHeader>
            <CardContent>
              {financialChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={350}>
                  <ComposedChart data={financialChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="dateStr" />
                    <YAxis tickFormatter={(value) => formatCurrency(value)} label={{ value: "Valor Acumulado (R$)", angle: -90, position: "insideLeft" }} />
                    <Tooltip formatter={(value: any) => formatCurrency(value)} />
                    <Legend />
                    <Line type="monotone" dataKey="plannedValue" stroke="#3b82f6" name="Planejado Acumulado" dot={true} strokeWidth={2} />
                    <Line type="monotone" dataKey="actualValue" stroke="#10b981" name="Realizado Acumulado" dot={true} strokeWidth={2} />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-64 text-gray-500">
                  <AlertCircle className="w-5 h-5 mr-2" /> 
                  Sem dados financeiros disponíveis. Verifique se a EAP foi importada.
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Acumulado por Semana */}
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center flex-wrap gap-4">
              <div>
                <CardTitle>Acumulado por Semana</CardTitle>
                <CardDescription>Evolução acumulada de pontos planejados vs realizados ao longo das semanas</CardDescription>
              </div>
              <div className="flex gap-2">
                <div>
                  <Label className="text-xs">Semana Início</Label>
                  <Input 
                    type="number" 
                    value={weekRange.start} 
                    onChange={(e) => setWeekRange(prev => ({ ...prev, start: parseInt(e.target.value) || 1 }))} 
                    className="w-20 h-8 text-sm" 
                    min={1} 
                  />
                </div>
                <div>
                  <Label className="text-xs">Semana Fim</Label>
                  <Input 
                    type="number" 
                    value={weekRange.end} 
                    onChange={(e) => setWeekRange(prev => ({ ...prev, end: parseInt(e.target.value) || 52 }))} 
                    className="w-20 h-8 text-sm" 
                    min={1} 
                  />
                </div>
                <Button variant="outline" size="sm" onClick={() => refetchAcumulado()} className="mt-4">
                  <Filter className="w-4 h-4 mr-1" /> Filtrar
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {acumuladoChartData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={350}>
                  <ComposedChart data={acumuladoChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="week" />
                    <YAxis label={{ value: "Pontos Acumulados", angle: -90, position: "insideLeft" }} />
                    <Tooltip formatter={(value: any) => formatPoints(value)} />
                    <Legend />
                    <Line type="monotone" dataKey="plannedPoints" stroke="#3b82f6" name="Planejado Acumulado" dot={true} strokeWidth={2} />
                    <Line type="monotone" dataKey="actualPoints" stroke="#10b981" name="Realizado Acumulado" dot={true} strokeWidth={2} />
                  </ComposedChart>
                </ResponsiveContainer>
                <div className="overflow-x-auto mt-6">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-gray-50">
                        <th className="text-left py-3 px-3">Semana</th>
                        <th className="text-right py-3 px-3">Pontos Plan. Acum.</th>
                        <th className="text-right py-3 px-3">Pontos Real. Acum.</th>
                        <th className="text-right py-3 px-3">Valor Plan. Acum.</th>
                        <th className="text-right py-3 px-3">Valor Real. Acum.</th>
                        <th className="text-right py-3 px-3">% Execução</th>
                      </tr>
                    </thead>
                    <tbody>
                      {acumuladoData?.map((week) => (
                        <tr key={week.week} className="border-b hover:bg-gray-50">
                          <td className="py-2 px-3 font-medium">Semana {week.week}</td>
                          <td className="text-right py-2 px-3">{formatPoints(week.plannedPoints)}</td>
                          <td className="text-right py-2 px-3 text-green-600">{formatPoints(week.actualPoints)}</td>
                          <td className="text-right py-2 px-3">{formatCurrency(week.plannedValue)}</td>
                          <td className="text-right py-2 px-3 text-green-600">{formatCurrency(week.actualValue)}</td>
                          <td className="text-right py-2 px-3 font-semibold">{week.progress.toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-center h-64 text-gray-500">
                <AlertCircle className="w-5 h-5 mr-2" /> Sem dados disponíveis para o período selecionado
              </div>
            )}
          </CardContent>
        </Card>

        {/* Resumo Executivo */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Resumo do Contrato</CardTitle>
              <CardDescription>Informações contratuais do projeto</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between">
                <span className="text-gray-500">Valor Total do Contrato:</span>
                <span className="font-semibold">{formatCurrency(summary?.contractConfig?.totalValue || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Total de Pontos Programados:</span>
                <span className="font-semibold">{formatPoints(summary?.contractConfig?.totalPoints || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Valor por Ponto:</span>
                <span className="font-semibold">{formatCurrency(summary?.contractConfig?.valuePerPoint || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Data de Assinatura:</span>
                <span className="font-semibold">{formatDateSimple(summary?.contractConfig?.signatureDate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Semana Atual do Contrato:</span>
                <span className="font-semibold">{summary?.contractConfig?.currentWeek || 0}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Resumo de Avanço</CardTitle>
              <CardDescription>Métricas de execução do projeto</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between">
                <span className="text-gray-500">Total de Atividades:</span>
                <span className="font-semibold">{summary?.currentStatus?.totalTasks || 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Atividades Concluídas:</span>
                <span className="font-semibold text-green-600">{summary?.currentStatus?.completedTasks || 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Taxa de Conclusão:</span>
                <span className="font-semibold">{summary?.currentStatus?.completionRate?.toFixed(1) || 0}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Valor Realizado (EAP):</span>
                <span className="font-semibold text-green-600">{formatCurrency(summary?.currentStatus?.totalActualValue || 0)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 mt-2">
                <span className="text-gray-500 font-medium">Valor a Realizar:</span>
                <span className="font-semibold text-orange-600">{formatCurrency(summary?.currentStatus?.valorARealizar || 0)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}