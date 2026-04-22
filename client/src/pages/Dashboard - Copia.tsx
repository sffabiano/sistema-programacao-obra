import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ComposedChart, Bar, BarChart } from "recharts";
import { AlertCircle, Download, RefreshCw, Filter } from "lucide-react";
import { format, subDays } from "date-fns";
import { toast } from "sonner";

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

export default function Dashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [dateRange, setDateRange] = useState({ start: subDays(new Date(), 90), end: new Date() });
  const [weekRange, setWeekRange] = useState({ start: 1, end: 26 });
  const [selectedDiscipline, setSelectedDiscipline] = useState("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { data: disciplines } = trpc.dashboard.getDisciplines.useQuery();

  const { data: sCurveData, isLoading: sCurveLoading, error: sCurveError, refetch: refetchSCurve } = trpc.dashboard.getSCurveData.useQuery(
    { startDate: dateRange.start, endDate: dateRange.end, discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline },
    { retry: false }
  );

  const { data: summary, refetch: refetchSummary } = trpc.dashboard.getExecutiveSummary.useQuery();
  const { data: rundown, refetch: refetchRundown } = trpc.dashboard.getRundown.useQuery({
    startWeek: weekRange.start,
    endWeek: weekRange.end,
    discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
  });

  useEffect(() => {
    if (sCurveError && sCurveError.message?.includes("Nenhum projeto")) {
      setLocation("/admin");
    }
  }, [sCurveError, setLocation]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([refetchSCurve(), refetchSummary(), refetchRundown()]);
    setIsRefreshing(false);
    toast.success("Dados atualizados");
  };

  const handleExportCSV = () => {
    if (!sCurveData?.data) {
      toast.error("Nenhum dado para exportar");
      return;
    }
    const exportData = sCurveData.data.map(point => ({
      "Data": format(point.date, "dd/MM/yyyy"),
      "Planejado (%)": point.plannedPhysical.toFixed(2),
      "Realizado (%)": point.actualPhysical.toFixed(2),
      "Projeção (%)": point.projectedPhysical?.toFixed(2) || point.actualPhysical.toFixed(2),
      "Pontos Planejados": formatPoints(point.plannedPoints),
      "Pontos Realizados": formatPoints(point.actualPoints),
      "Valor Planejado": formatCurrency(point.plannedValue),
      "Valor Realizado": formatCurrency(point.actualValue),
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

  if (sCurveLoading) {
    return <div className="flex items-center justify-center min-h-screen"><div className="text-lg">Carregando dados...</div></div>;
  }

  const chartData = sCurveData?.data.map(point => ({
    date: format(point.date, "dd/MM"),
    planned: point.plannedPhysical,
    actual: point.actualPhysical,
    projected: point.projectedPhysical || point.actualPhysical,
    plannedPoints: point.plannedPoints,
    actualPoints: point.actualPoints,
  })) || [];

  const rundownChartData = rundown?.map(item => ({
    week: `Sem ${item.week}`,
    planned: item.plannedPoints,
    actual: item.actualPoints,
  })) || [];

  const actualPoints = sCurveData?.summary?.totalActualPoints || 0;
  const budgetedPoints = sCurveData?.summary?.totalBudgetedPoints || 1;
  const overallProgress = (actualPoints / budgetedPoints) * 100;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-600 mt-1">Acompanhamento de avanço físico e financeiro do projeto</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleExportCSV} disabled={!sCurveData}>
              <Download className="w-4 h-4 mr-2" /> Exportar CSV
            </Button>
            <Button variant="outline" onClick={handleRefresh} disabled={isRefreshing}>
              <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? "animate-spin" : ""}`} /> Atualizar
            </Button>
          </div>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4 flex-wrap">
              <Filter className="w-4 h-4 text-gray-500" />
              <Label className="font-medium">Filtrar por Disciplina:</Label>
              <Select value={selectedDiscipline} onValueChange={setSelectedDiscipline}>
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Todas as Disciplinas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as Disciplinas</SelectItem>
                  {disciplines?.map((d: any) => (
                    <SelectItem key={d.code} value={d.code}>{d.code} - {d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={handleRefresh}>Aplicar Filtro</Button>
            </div>
          </CardContent>
        </Card>

        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
              <CardTitle className="text-sm font-medium text-gray-500">Valor Realizado</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(sCurveData?.summary?.totalActualValue || 0)}</div>
              <p className="text-xs text-gray-500 mt-2">de {formatCurrency(sCurveData?.summary?.totalBudgetedValue || 0)}</p>
              <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                <div className="bg-green-600 h-2 rounded-full" style={{ width: `${Math.min(100, overallProgress)}%` }} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Status do Projeto</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{summary?.currentStatus?.completedTasks || 0}/{summary?.currentStatus?.totalTasks || 0}</div>
              <p className="text-xs text-gray-500 mt-2">atividades concluídas</p>
              <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                <div className="bg-blue-600 h-2 rounded-full" style={{ width: `${Math.min(100, summary?.currentStatus?.completionRate || 0)}%` }} />
              </div>
              <p className="text-xs text-gray-400 mt-1">Taxa: {summary?.currentStatus?.completionRate?.toFixed(1) || 0}%</p>
            </CardContent>
          </Card>
        </div>

        {/* Curva S Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Curva S - Avanço Físico</CardTitle>
            <CardDescription>Comparação entre planejado, realizado e projeção</CardDescription>
          </CardHeader>
          <CardContent>
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={400}>
                <ComposedChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis domain={[0, 100]} label={{ value: "Percentual (%)", angle: -90, position: "insideLeft" }} />
                  <Tooltip formatter={(value: any) => typeof value === "number" ? `${value.toFixed(2)}%` : value} />
                  <Legend />
                  <Line type="monotone" dataKey="planned" stroke="#3b82f6" name="Planejado" dot={false} strokeWidth={2} />
                  <Line type="monotone" dataKey="actual" stroke="#10b981" name="Realizado" dot={false} strokeWidth={2} />
                  <Line type="monotone" dataKey="projected" stroke="#f59e0b" name="Projeção" dot={false} strokeDasharray="5 5" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-64 text-gray-500"><AlertCircle className="w-5 h-5 mr-2" /> Sem dados disponíveis</div>
            )}
          </CardContent>
        </Card>

        {/* Curva de Pontos */}
        <Card>
          <CardHeader>
            <CardTitle>Curva de Pontos</CardTitle>
            <CardDescription>Evolução de pontos planejados vs realizados</CardDescription>
          </CardHeader>
          <CardContent>
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <ComposedChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis label={{ value: "Pontos", angle: -90, position: "insideLeft" }} />
                  <Tooltip formatter={(value: any) => formatPoints(value)} />
                  <Legend />
                  <Line type="monotone" dataKey="plannedPoints" stroke="#3b82f6" name="Pontos Planejados" dot={false} strokeWidth={2} />
                  <Line type="monotone" dataKey="actualPoints" stroke="#10b981" name="Pontos Realizados" dot={false} strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-64 text-gray-500"><AlertCircle className="w-5 h-5 mr-2" /> Sem dados disponíveis</div>
            )}
          </CardContent>
        </Card>

        {/* Rundown */}
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center flex-wrap gap-4">
              <div><CardTitle>Rundown - Distribuição por Semana</CardTitle><CardDescription>Pontos programados vs realizados por semana</CardDescription></div>
              <div className="flex gap-2">
                <div><Label className="text-xs">Semana Início</Label><Input type="number" value={weekRange.start} onChange={(e) => setWeekRange(prev => ({ ...prev, start: parseInt(e.target.value) || 1 }))} className="w-20 h-8 text-sm" min={1} /></div>
                <div><Label className="text-xs">Semana Fim</Label><Input type="number" value={weekRange.end} onChange={(e) => setWeekRange(prev => ({ ...prev, end: parseInt(e.target.value) || 52 }))} className="w-20 h-8 text-sm" min={1} /></div>
                <Button variant="outline" size="sm" onClick={handleRefresh} className="mt-4"><Filter className="w-4 h-4 mr-1" /> Filtrar</Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {rundownChartData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={rundownChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="week" />
                    <YAxis label={{ value: "Pontos", angle: -90, position: "insideLeft" }} />
                    <Tooltip formatter={(value: any) => formatPoints(value)} />
                    <Legend />
                    <Bar dataKey="planned" fill="#3b82f6" name="Planejado" />
                    <Bar dataKey="actual" fill="#10b981" name="Realizado" />
                  </BarChart>
                </ResponsiveContainer>
                <div className="overflow-x-auto mt-6">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b bg-gray-50"><th className="text-left py-3 px-3">Semana</th><th className="text-right py-3 px-3">Atividades</th><th className="text-right py-3 px-3">Pontos Plan.</th><th className="text-right py-3 px-3">Pontos Real.</th><th className="text-right py-3 px-3">Valor Plan.</th><th className="text-right py-3 px-3">Valor Real.</th><th className="text-right py-3 px-3">% Exec.</th></tr></thead>
                    <tbody>
                      {rundown?.map((week) => (
                        <tr key={week.week} className="border-b hover:bg-gray-50">
                          <td className="py-2 px-3 font-medium">Semana {week.week}</td>
                          <td className="text-right py-2 px-3">{week.taskCount || 0}</td>
                          <td className="text-right py-2 px-3">{formatPoints(week.plannedPoints)}</td>
                          <td className="text-right py-2 px-3 text-green-600">{formatPoints(week.actualPoints)}</td>
                          <td className="text-right py-2 px-3">{formatCurrency(week.plannedValue)}</td>
                          <td className="text-right py-2 px-3 text-green-600">{formatCurrency(week.actualValue)}</td>
                          <td className="text-right py-2 px-3">{week.progress.toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-center h-32 text-gray-500"><AlertCircle className="w-5 h-5 mr-2" /> Sem dados disponíveis</div>
            )}
          </CardContent>
        </Card>

        {/* Resumo Executivo */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader><CardTitle>Resumo do Contrato</CardTitle><CardDescription>Informações contratuais do projeto</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between"><span className="text-gray-500">Valor Total do Contrato:</span><span className="font-semibold">{formatCurrency(summary?.contractConfig?.totalValue || 0)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Total de Pontos Programados:</span><span className="font-semibold">{formatPoints(summary?.contractConfig?.totalPoints || 0)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Valor por Ponto:</span><span className="font-semibold">{formatCurrency(summary?.contractConfig?.valuePerPoint || 0)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Data de Assinatura:</span><span className="font-semibold">{summary?.contractConfig?.signatureDate ? format(new Date(summary.contractConfig.signatureDate), "dd/MM/yyyy") : "N/A"}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Semana Atual do Contrato:</span><span className="font-semibold">{summary?.contractConfig?.currentWeek || 0}</span></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Resumo de Avanço</CardTitle><CardDescription>Métricas de execução do projeto</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between"><span className="text-gray-500">Total de Atividades:</span><span className="font-semibold">{summary?.currentStatus?.totalTasks || 0}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Atividades Concluídas:</span><span className="font-semibold text-green-600">{summary?.currentStatus?.completedTasks || 0}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Taxa de Conclusão:</span><span className="font-semibold">{summary?.currentStatus?.completionRate?.toFixed(1) || 0}%</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Valor Realizado:</span><span className="font-semibold text-green-600">{formatCurrency(summary?.currentStatus?.totalActualValue || 0)}</span></div>
              <div className="flex justify-between border-t pt-2 mt-2"><span className="text-gray-500 font-medium">Valor a Realizar:</span><span className="font-semibold text-orange-600">{formatCurrency(summary?.currentStatus?.valorARealizar || 0)}</span></div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}