import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Search, ZoomIn, ZoomOut, Download, Filter, Calendar, X } from "lucide-react";
import { format, differenceInDays, addDays, subDays, min, max, startOfWeek, endOfWeek, eachDayOfInterval } from "date-fns";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { usePermissions } from "@/hooks/usePermissions";

// Função SIMPLES para formatar data - SEM conversão de fuso horário
const formatDateSimple = (date: Date | string | null | undefined): string => {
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

// Função para formatar data curta (dd/MM/yy)
const formatDateShort = (date: Date | string | null | undefined): string => {
  if (!date) return "";
  
  if (typeof date === 'string') {
    const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1].slice(-2)}`;
    }
  }
  
  if (date instanceof Date) {
    const year = date.getFullYear().toString().slice(-2);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${day}/${month}/${year}`;
  }
  
  return "";
};

interface GanttTask {
  id: number;
  taskId: string;
  taskCode: string;
  taskName: string;
  startDate: Date;
  endDate: Date;
  physicalCompletePct: number;
  statusCode: string;
  area: string;
  tipo: string;
  discipline: string;
  disciplineName: string;
  duration: number;
  budgetedPoints: number;
  actualPoints: number;
}

export default function Gantt() {
  const [, setLocation] = useLocation();
  const { canExportExcel } = usePermissions();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedArea, setSelectedArea] = useState("all");
  const [selectedDiscipline, setSelectedDiscipline] = useState("all");
  const [selectedTipo, setSelectedTipo] = useState("all");
  const [zoomLevel, setZoomLevel] = useState(1);
  const [viewStartDate, setViewStartDate] = useState<Date>(() => subDays(new Date(), 30));
  const [viewEndDate, setViewEndDate] = useState<Date>(() => addDays(new Date(), 90));
  const [dateFilterStart, setDateFilterStart] = useState<string>("");
  const [dateFilterEnd, setDateFilterEnd] = useState<string>("");
  const [isFiltering, setIsFiltering] = useState(false);
  const [globalMinDate, setGlobalMinDate] = useState<Date | null>(null);
  const [globalMaxDate, setGlobalMaxDate] = useState<Date | null>(null);
  const [headerDates, setHeaderDates] = useState<Date[]>([]);

  // Buscar áreas, disciplinas e tipos do backend
  const { data: areas } = trpc.gantt.getAreas.useQuery();
  const { data: disciplines } = trpc.gantt.getDisciplines.useQuery();
  const { data: tipos } = trpc.gantt.getTipos.useQuery();

  const { data: ganttData, isLoading, error, refetch } = trpc.gantt.getAllTasks.useQuery({
    area: selectedArea === "all" ? undefined : selectedArea,
    discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
    tipo: selectedTipo === "all" ? undefined : selectedTipo,
    search: searchTerm || undefined,
    startDate: dateFilterStart ? new Date(dateFilterStart) : undefined,
    endDate: dateFilterEnd ? new Date(dateFilterEnd) : undefined,
  });

  useEffect(() => {
    if (error && error.message?.includes("Nenhum projeto")) {
      setLocation("/admin");
    }
  }, [error, setLocation]);

  useEffect(() => {
    if (ganttData?.tasks && ganttData.tasks.length > 0) {
      const startDates = ganttData.tasks.map(t => t.startDate).filter(d => d);
      const endDates = ganttData.tasks.map(t => t.endDate).filter(d => d);
      
      if (startDates.length > 0 && endDates.length > 0) {
        const minDate = min(startDates);
        const maxDate = max(endDates);
        setGlobalMinDate(minDate);
        setGlobalMaxDate(maxDate);
        
        if (!dateFilterStart && !dateFilterEnd && !viewStartDate) {
          setViewStartDate(minDate);
          setViewEndDate(maxDate);
        }
      }
    }
  }, [ganttData, dateFilterStart, dateFilterEnd]);

  useEffect(() => {
    const days = eachDayOfInterval({ start: viewStartDate, end: viewEndDate });
    if (zoomLevel === 1) {
      const mondays: Date[] = [];
      let current = startOfWeek(viewStartDate, { weekStartsOn: 1 });
      while (current <= viewEndDate) {
        mondays.push(new Date(current));
        current = addDays(current, 7);
      }
      setHeaderDates(mondays);
    } else {
      const months: Date[] = [];
      let current = new Date(viewStartDate.getFullYear(), viewStartDate.getMonth(), 1);
      while (current <= viewEndDate) {
        months.push(new Date(current));
        current.setMonth(current.getMonth() + 1);
      }
      setHeaderDates(months);
    }
  }, [viewStartDate, viewEndDate, zoomLevel]);

  const applyFilters = () => {
    setIsFiltering(true);
    refetch();
    setTimeout(() => setIsFiltering(false), 500);
  };

  const clearFilters = () => {
    setSearchTerm("");
    setSelectedArea("all");
    setSelectedDiscipline("all");
    setSelectedTipo("all");
    setDateFilterStart("");
    setDateFilterEnd("");
    if (globalMinDate && globalMaxDate) {
      setViewStartDate(globalMinDate);
      setViewEndDate(globalMaxDate);
    } else {
      setViewStartDate(subDays(new Date(), 30));
      setViewEndDate(addDays(new Date(), 90));
    }
    refetch();
  };

  const hasActiveFilters = selectedArea !== "all" || selectedDiscipline !== "all" || selectedTipo !== "all" || searchTerm !== "" || dateFilterStart !== "" || dateFilterEnd !== "";

  const allTasks = ganttData?.tasks || [];
  const filteredTasks = allTasks;

  const formatCurrency = (value: number): string => {
    if (value === undefined || value === null) return "R$ 0";
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const calculateBarPosition = (startDate: Date, endDate: Date) => {
    const totalDays = differenceInDays(viewEndDate, viewStartDate);
    if (totalDays <= 0) return { left: "0%", width: "0%" };
    
    let startOffset = differenceInDays(startDate, viewStartDate);
    let duration = differenceInDays(endDate, startDate) + 1;
    
    if (startDate < viewStartDate) {
      const visibleDuration = differenceInDays(endDate, viewStartDate) + 1;
      startOffset = 0;
      duration = Math.max(0, visibleDuration);
    }
    
    if (endDate > viewEndDate) {
      const visibleDuration = differenceInDays(viewEndDate, Math.max(startDate, viewStartDate)) + 1;
      duration = Math.max(0, visibleDuration);
    }
    
    if (duration <= 0) return { left: "0%", width: "0%" };
    
    const leftPercent = (startOffset / totalDays) * 100;
    const widthPercent = (duration / totalDays) * 100;
    
    return {
      left: `${Math.max(0, Math.min(100, leftPercent))}%`,
      width: `${Math.max(0, Math.min(100, widthPercent))}%`,
    };
  };

  const renderHeader = () => {
    if (zoomLevel === 1) {
      return headerDates.map((weekStart, index) => {
        const weekEnd = addDays(weekStart, 6);
        return (
          <div key={index} className="flex-shrink-0 text-center border-r bg-blue-50" style={{ width: `${100 / headerDates.length}%` }}>
            <div className="text-xs font-medium py-1">Semana {index + 1}</div>
            <div className="text-[10px] text-gray-500 pb-1">{formatDateShort(weekStart)} - {formatDateShort(weekEnd)}</div>
          </div>
        );
      });
    } else {
      return headerDates.map((monthStart, index) => {
        const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0);
        return (
          <div key={index} className="flex-shrink-0 text-center border-r bg-green-50" style={{ width: `${100 / headerDates.length}%` }}>
            <div className="text-xs font-medium py-1">{format(monthStart, "MMM/yyyy")}</div>
            <div className="text-[10px] text-gray-500 pb-1">{formatDateShort(monthStart)} - {formatDateShort(monthEnd)}</div>
          </div>
        );
      });
    }
  };

  const handleZoomIn = () => {
    if (zoomLevel < 2) setZoomLevel(zoomLevel + 1);
    const center = new Date((viewStartDate.getTime() + viewEndDate.getTime()) / 2);
    const halfRange = differenceInDays(viewEndDate, viewStartDate) / 4;
    setViewStartDate(subDays(center, halfRange));
    setViewEndDate(addDays(center, halfRange));
  };

  const handleZoomOut = () => {
    if (zoomLevel > 1) setZoomLevel(zoomLevel - 1);
    const center = new Date((viewStartDate.getTime() + viewEndDate.getTime()) / 2);
    const doubleRange = differenceInDays(viewEndDate, viewStartDate) * 2;
    setViewStartDate(subDays(center, doubleRange));
    setViewEndDate(addDays(center, doubleRange));
  };

  const handlePanLeft = () => {
    const range = differenceInDays(viewEndDate, viewStartDate);
    const panAmount = Math.max(30, Math.floor(range / 3));
    setViewStartDate(subDays(viewStartDate, panAmount));
    setViewEndDate(subDays(viewEndDate, panAmount));
  };

  const handlePanRight = () => {
    const range = differenceInDays(viewEndDate, viewStartDate);
    const panAmount = Math.max(30, Math.floor(range / 3));
    setViewStartDate(addDays(viewStartDate, panAmount));
    setViewEndDate(addDays(viewEndDate, panAmount));
  };

  const handleResetView = () => {
    if (globalMinDate && globalMaxDate) {
      setViewStartDate(globalMinDate);
      setViewEndDate(globalMaxDate);
    } else {
      setViewStartDate(subDays(new Date(), 90));
      setViewEndDate(addDays(new Date(), 180));
    }
    setZoomLevel(1);
  };

  const handleDownloadExcel = () => {
    if (filteredTasks.length === 0) {
      toast.error("Nenhuma atividade para exportar");
      return;
    }
    
    const exportData = filteredTasks.map(task => ({
      "Activity ID": task.taskId,
      "Área": task.area || "-",
      "Tipo": task.tipo || "-",
      "Disciplina": task.disciplineName || task.discipline,
      "Activity Name": task.taskName,
      "Data Início": formatDateSimple(task.startDate),
      "Data Término": formatDateSimple(task.endDate),
      "Duração (dias)": task.duration,
      "Avanço Físico (%)": task.physicalCompletePct,
      "Pontos Orçados": task.budgetedPoints,
      "Pontos Realizados": task.actualPoints,
      "Status": task.statusCode || "Em andamento",
    }));
    
    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Gantt");
    XLSX.writeFile(workbook, `gantt_${format(new Date(), "yyyy-MM-dd")}.xlsx`);
    toast.success("Gantt exportado com sucesso!");
  };

  const valuePerPoint = 147.1047;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-full mx-auto space-y-6">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Gantt</h1>
            <p className="text-gray-600">Visualize o cronograma de atividades</p>
          </div>
          <div className="flex gap-2">
            {canExportExcel && (
              <Button variant="outline" onClick={handleDownloadExcel}>
                <Download className="w-4 h-4 mr-2" />
                Exportar Excel
              </Button>
            )}
          </div>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
              <div>
                <Label className="font-medium">Pesquisar:</Label>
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
                  <Label className="font-medium">Área:</Label>
                  <Select value={selectedArea} onValueChange={setSelectedArea}>
                    <SelectTrigger className="mt-1">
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
                <div>
                  <Label className="font-medium">Disciplina:</Label>
                  <Select value={selectedDiscipline} onValueChange={setSelectedDiscipline}>
                    <SelectTrigger className="mt-1">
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
                <div>
                  <Label className="font-medium">Tipo:</Label>
                  <Select value={selectedTipo} onValueChange={setSelectedTipo}>
                    <SelectTrigger className="mt-1">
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
              <div>
                <Label className="font-medium">Data Início (filtro):</Label>
                <Input type="date" value={dateFilterStart} onChange={(e) => setDateFilterStart(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label className="font-medium">Data Término (filtro):</Label>
                <Input type="date" value={dateFilterEnd} onChange={(e) => setDateFilterEnd(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <Button onClick={applyFilters} disabled={isFiltering}>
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
          <CardContent className="pt-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleZoomOut}><ZoomOut className="w-4 h-4" /></Button>
                <Button variant="outline" size="sm" onClick={handleZoomIn}><ZoomIn className="w-4 h-4" /></Button>
                <Button variant="outline" size="sm" onClick={handlePanLeft}>←</Button>
                <Button variant="outline" size="sm" onClick={handleResetView}><Calendar className="w-4 h-4 mr-1" /> Ver Tudo</Button>
                <Button variant="outline" size="sm" onClick={handlePanRight}>→</Button>
              </div>
              <div className="text-sm text-gray-500">
                {globalMinDate && globalMaxDate && <span className="mr-3">Projeto: {formatDateSimple(globalMinDate)} a {formatDateSimple(globalMaxDate)}</span>}
                Visualizando: {formatDateSimple(viewStartDate)} a {formatDateSimple(viewEndDate)} | 
                Zoom: {zoomLevel === 1 ? "Semanas" : "Meses"} | 
                Atividades: {filteredTasks.length}
              </div>
            </div>
          </CardContent>
        </Card>

        {isLoading ? (
          <Card><CardContent className="py-8 text-center text-gray-500">Carregando cronograma...</CardContent></Card>
        ) : filteredTasks.length === 0 ? (
          <Card><CardContent className="py-8 text-center text-gray-500">Nenhuma atividade encontrada. Verifique os filtros ou importe uma planilha.</CardContent></Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Cronograma de Atividades</CardTitle>
              <CardDescription>As barras são proporcionais ao período visualizado. Use os botões de zoom e navegação para ajustar a visualização.</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <div className="min-w-[800px]">
                <div className="flex border-b bg-gray-50 sticky top-0 z-10">
                  <div className="w-96 flex-shrink-0 p-2 font-medium border-r bg-gray-50">Atividade</div>
                  <div className="flex-1 flex">{renderHeader()}</div>
                </div>
                <div className="divide-y">
                  {filteredTasks.map((task) => {
                    const { left, width } = calculateBarPosition(task.startDate, task.endDate);
                    const progressPercent = task.physicalCompletePct;
                    const totalValue = task.budgetedPoints * valuePerPoint;
                    const disciplineDisplay = task.disciplineName || task.discipline;
                    
                    return (
                      <div key={task.id} className="flex hover:bg-gray-50 group">
                        <div className="w-96 flex-shrink-0 p-2 border-r">
                          <div className="font-mono text-xs text-gray-500">{task.taskId}</div>
                          <div className="text-xs text-purple-600">{task.area || "-"}</div>
                          <div className="text-xs text-green-600">{task.tipo || "-"}</div>
                          <div className="text-xs text-blue-600">{disciplineDisplay}</div>
                          <div className="font-medium text-sm truncate mt-1" title={task.taskName}>{task.taskName}</div>
                          <div className="flex justify-between text-xs text-gray-400 mt-1">
                            <span>{formatDateSimple(task.startDate)}</span><span>→</span><span>{formatDateSimple(task.endDate)}</span>
                          </div>
                          <div className="flex justify-between text-xs mt-1">
                            <span className="text-blue-600">Pontos: {task.budgetedPoints.toLocaleString('pt-BR')}</span>
                            <span className="text-green-600">Real: {task.actualPoints.toLocaleString('pt-BR')}</span>
                          </div>
                          <div className="text-xs text-purple-600">{formatCurrency(totalValue)}</div>
                          <div className="w-full bg-gray-200 rounded-full h-1 mt-1">
                            <div className="bg-green-500 h-1 rounded-full" style={{ width: `${progressPercent}%` }} />
                          </div>
                        </div>
                        <div className="flex-1 relative min-h-[80px]">
                          <div className="absolute inset-0 flex">
                            {headerDates.map((_, idx) => (
                              <div key={idx} className="border-r border-gray-100" style={{ width: `${100 / headerDates.length}%` }} />
                            ))}
                          </div>
                          {left !== "0%" && width !== "0%" && parseFloat(width) > 0 && (
                            <div className="absolute top-2 h-12 rounded-md overflow-hidden transition-all cursor-pointer" style={{ left, width, backgroundColor: "#3b82f6" }}>
                              <div className="absolute left-0 top-0 h-full bg-green-500 opacity-70" style={{ width: `${progressPercent}%` }} />
                              <div className="absolute inset-0 flex items-center justify-center text-white text-xs font-medium opacity-0 group-hover:opacity-100 transition-opacity bg-black bg-opacity-75 z-10">
                                <div className="text-center">
                                  <div className="font-mono">{task.taskId}</div>
                                  <div>{progressPercent}% concluído</div>
                                  <div>{formatCurrency(totalValue)}</div>
                                  <div className="text-[10px]">{formatDateShort(task.startDate)} → {formatDateShort(task.endDate)}</div>
                                </div>
                              </div>
                            </div>
                          )}
                          <div className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-20" style={{ left: `${Math.min(100, Math.max(0, (differenceInDays(new Date(), viewStartDate) / Math.max(1, differenceInDays(viewEndDate, viewStartDate))) * 100))}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}