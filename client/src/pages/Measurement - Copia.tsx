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
import { Search, Download, Filter, ChevronLeft, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import * as XLSX from "xlsx";

// Função para formatar moeda
const formatCurrency = (value: number): string => {
  if (value === undefined || value === null) return "R$ 0,00";
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

// Função para formatar pontos
const formatPoints = (value: number): string => {
  if (value === undefined || value === null) return "0";
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
};

export default function Measurement() {
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDiscipline, setSelectedDiscipline] = useState("all");
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(50);
  const [isExporting, setIsExporting] = useState(false);

  const utils = trpc.useUtils();

  // Obter disciplinas
  const { data: disciplines } = trpc.measurement.getDisciplines.useQuery();

  // Obter dados de medição
  const { data: measurementData, isLoading, error, refetch } = trpc.measurement.getMeasurementData.useQuery({
    startDate: dateRange.start ? new Date(dateRange.start) : undefined,
    endDate: dateRange.end ? new Date(dateRange.end) : undefined,
    discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
    search: searchTerm || undefined,
    page: currentPage,
    limit: itemsPerPage,
  });

  // Redirecionar se não houver projeto
  useEffect(() => {
    if (error && error.message?.includes("Nenhum projeto")) {
      setLocation("/admin");
    }
  }, [error, setLocation]);

  // Aplicar filtros
  const applyFilters = () => {
    setCurrentPage(1);
    refetch();
  };

  // Limpar filtros
  const clearFilters = () => {
    setSearchTerm("");
    setSelectedDiscipline("all");
    setDateRange({ start: "", end: "" });
    setCurrentPage(1);
    refetch();
  };

  // Exportar Excel
  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const allData = await utils.measurement.getMeasurementData.fetch({
        startDate: dateRange.start ? new Date(dateRange.start) : undefined,
        endDate: dateRange.end ? new Date(dateRange.end) : undefined,
        discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
        search: searchTerm || undefined,
        page: 1,
        limit: 10000,
      });

      if (!allData?.data || allData.data.length === 0) {
        toast.error("Nenhum dado para exportar");
        setIsExporting(false);
        return;
      }

      const exportData = allData.data.map(item => ({
        "Activity ID": item.activityId,
        "Disciplina": `${item.discipline} - ${item.disciplineName}`,
        "Activity Name": item.activityName,
        "Data Início": item.startDate ? format(new Date(item.startDate), "dd/MM/yyyy") : "",
        "Data Término": item.endDate ? format(new Date(item.endDate), "dd/MM/yyyy") : "",
        "Pontos Orçados": formatPoints(item.budgetedPoints),
        "Pontos Realizados": formatPoints(item.actualPoints),
        "Avanço Físico (%)": item.physicalCompletePct.toFixed(2),
        "Valor Total (R$)": formatCurrency(item.totalValue),
        "Valor Realizado (R$)": formatCurrency(item.actualValue),
        "Valor a Realizar (R$)": formatCurrency(item.remainingValue),
        "Financeiro EAP (R$)": formatCurrency(item.eapFinancialValue || 0),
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

  const totalPages = measurementData?.pagination?.totalPages || 1;
  const summary = measurementData?.summary;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Medição</h1>
            <p className="text-gray-600 mt-1">Acompanhamento de atividades para medição</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleExportExcel} disabled={isExporting}>
              <Download className="w-4 h-4 mr-2" />
              {isExporting ? "Exportando..." : "Exportar Excel"}
            </Button>
          </div>
        </div>

        {/* Cards de Resumo */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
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
                  <div 
                    className="bg-orange-600 h-1 rounded-full" 
                    style={{ width: `${Math.min(100, summary?.overallProgress || 0)}%` }}
                  />
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  {formatCurrency(summary?.totalActualValue || 0)} de {formatCurrency(summary?.totalBudgetedValue || 0)}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filtros */}
        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
              <div>
                <Label className="font-medium">Disciplina</Label>
                <Select value={selectedDiscipline} onValueChange={setSelectedDiscipline}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Todas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as Disciplinas</SelectItem>
                    {disciplines?.map((d: any) => (
                      <SelectItem key={d.code} value={d.code}>
                        {d.code} - {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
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
              <Button variant="outline" onClick={clearFilters}>
                Limpar
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Tabela de Atividades */}
        <Card>
          <CardHeader>
            <CardTitle>Atividades para Medição</CardTitle>
            <CardDescription>
              Lista de atividades com informações de planejado, realizado e financeiro EAP
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-gray-500">Carregando...</div>
            ) : measurementData?.data && measurementData.data.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Activity ID</TableHead>
                        <TableHead>Disciplina</TableHead>
                        <TableHead>Activity Name</TableHead>
                        <TableHead>Período</TableHead>
                        <TableHead className="text-right">Pontos</TableHead>
                        <TableHead className="text-right">Avanço</TableHead>
                        <TableHead className="text-right">Valores</TableHead>
                        <TableHead className="text-right">Financeiro EAP</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {measurementData.data.map((item: any) => (
                        <TableRow key={item.id} className="hover:bg-gray-50">
                          <TableCell className="font-mono text-sm">{item.activityId}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="bg-blue-50">
                              {item.discipline} - {item.disciplineName}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-xs truncate" title={item.activityName}>
                            {item.activityName}
                          </TableCell>
                          <TableCell className="text-sm">
                            {item.startDate ? format(new Date(item.startDate), "dd/MM/yy") : "-"}
                            <br />
                            {item.endDate ? format(new Date(item.endDate), "dd/MM/yy") : "-"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="text-sm font-medium">{formatPoints(item.budgetedPoints)}</div>
                            <div className="text-xs text-green-600">Real: {formatPoints(item.actualPoints)}</div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="text-lg font-bold text-blue-600">{item.physicalCompletePct.toFixed(1)}%</div>
                            <div className="w-full bg-gray-200 rounded-full h-1 mt-1">
                              <div 
                                className="bg-blue-600 h-1 rounded-full" 
                                style={{ width: `${Math.min(100, item.physicalCompletePct)}%` }}
                              />
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="text-sm font-medium text-purple-600">{formatCurrency(item.totalValue)}</div>
                            <div className="text-xs text-green-600">Real: {formatCurrency(item.actualValue)}</div>
                            <div className="text-xs text-orange-600">Rest: {formatCurrency(item.remainingValue)}</div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="text-sm font-medium text-indigo-600">
                              {formatCurrency(item.eapFinancialValue || 0)}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Paginação */}
                {totalPages > 1 && (
                  <div className="flex justify-between items-center mt-4 pt-4 border-t">
                    <div className="text-sm text-gray-500">
                      Mostrando {((currentPage - 1) * itemsPerPage) + 1} a {Math.min(currentPage * itemsPerPage, measurementData?.pagination?.total || 0)} de {measurementData?.pagination?.total || 0} atividades
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Anterior
                      </Button>
                      <span className="text-sm py-2 px-3">
                        Página {currentPage} de {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        disabled={currentPage === totalPages}
                      >
                        Próxima
                        <ChevronRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-8 text-gray-500">
                Nenhuma atividade encontrada
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}