import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Search, ZoomIn, ZoomOut, Download, Calendar } from "lucide-react";
import { format, differenceInDays, addDays, subDays } from "date-fns";
import { toast } from "sonner";
import * as XLSX from "xlsx";

// Interface para as tarefas do Gantt
interface GanttTask {
  id: number;
  taskId: string;
  taskCode: string;
  taskName: string;
  startDate: Date;
  endDate: Date;
  physicalCompletePct: number;
  statusCode: string;
  discipline: string;
  duration: number;
}

export default function Gantt() {
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDiscipline, setSelectedDiscipline] = useState("all");
  const [zoomLevel, setZoomLevel] = useState(1); // 1 = dias, 2 = semanas, 3 = meses
  const [viewStartDate, setViewStartDate] = useState<Date>(new Date());
  const [viewEndDate, setViewEndDate] = useState<Date>(() => {
    const date = new Date();
    date.setDate(date.getDate() + 60);
    return date;
  });
  
  const ganttContainerRef = useRef<HTMLDivElement>(null);

  // Queries
  const { data: weeklyData, error: weeklyError, isLoading: weeklyLoading } = trpc.meeting.getWeeklyPlanning.useQuery(
    { startWeek: 1 },
    { retry: false }
  );

  // Redirecionar se não houver projeto
  useEffect(() => {
    if (weeklyError && weeklyError.message?.includes("Nenhum projeto")) {
      setLocation("/admin");
    }
  }, [weeklyError, setLocation]);

  // Extrair disciplina do Activity ID
  const extractDiscipline = (activityId: string): string => {
    if (!activityId) return "";
    const parts = activityId.split("-");
    if (parts.length >= 2) {
      return parts[1].toUpperCase();
    }
    const match = activityId.match(/^[A-Z]+-([A-Z])-/i);
    if (match) return match[1].toUpperCase();
    return activityId.charAt(0).toUpperCase();
  };

  // Verificar se disciplina é válida (não Z, P, S)
  const isValidDiscipline = (discipline: string): boolean => {
    const invalidDisciplines = ["Z", "P", "S"];
    return !invalidDisciplines.includes(discipline);
  };

  // Coletar todas as tarefas
  const getAllTasks = (): GanttTask[] => {
    if (!weeklyData?.weeks) return [];
    
    const tasksMap = new Map<number, GanttTask>();
    
    for (const week of weeklyData.weeks) {
      for (const task of week.tasks) {
        if (!tasksMap.has(task.id)) {
          const discipline = extractDiscipline(task.activityId);
          if (isValidDiscipline(discipline)) {
            tasksMap.set(task.id, {
              id: task.id,
              taskId: task.activityId,
              taskCode: task.activityId,
              taskName: task.activityName,
              startDate: new Date(task.startDate),
              endDate: new Date(task.finishDate),
              physicalCompletePct: task.physicalCompletePct || 0,
              statusCode: task.statusCode || "",
              discipline: discipline,
              duration: differenceInDays(new Date(task.finishDate), new Date(task.startDate)) + 1,
            });
          }
        }
      }
    }
    
    return Array.from(tasksMap.values());
  };

  // Filtrar tarefas
  const filterTasks = (tasks: GanttTask[]): GanttTask[] => {
    return tasks.filter(task => {
      const matchesDiscipline = selectedDiscipline === "all" || task.discipline === selectedDiscipline;
      const matchesSearch = searchTerm === "" || 
        task.taskId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        task.taskName?.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesDiscipline && matchesSearch;
    });
  };

  // Calcular posição e largura da barra
  const calculateBarPosition = (startDate: Date, endDate: Date) => {
    const totalDays = differenceInDays(viewEndDate, viewStartDate);
    const startOffset = differenceInDays(startDate, viewStartDate);
    const duration = differenceInDays(endDate, startDate) + 1;
    
    const leftPercent = (startOffset / totalDays) * 100;
    const widthPercent = (duration / totalDays) * 100;
    
    return {
      left: `${Math.max(0, leftPercent)}%`,
      width: `${Math.min(100 - leftPercent, widthPercent)}%`,
    };
  };

  // Gerar cabeçalho do Gantt (dias ou semanas)
  const renderHeader = () => {
    const days: Date[] = [];
    let currentDate = new Date(viewStartDate);
    
    while (currentDate <= viewEndDate) {
      days.push(new Date(currentDate));
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    if (zoomLevel === 1) {
      // Mostrar dias
      return days.map((date, index) => {
        const isWeekend = date.getDay() === 0 || date.getDay() === 6;
        return (
          <div
            key={index}
            className={`flex-shrink-0 w-12 text-center text-xs border-r py-2 ${
              isWeekend ? "bg-gray-100" : ""
            }`}
          >
            <div>{format(date, "dd/MM")}</div>
            <div className="text-gray-400 text-[10px]">
              {format(date, "EEE")}
            </div>
          </div>
        );
      });
    } else {
      // Mostrar semanas
      const weeks: { start: Date; end: Date }[] = [];
      let weekStart = new Date(viewStartDate);
      const dayOfWeek = weekStart.getDay();
      const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      weekStart.setDate(weekStart.getDate() - daysToMonday);
      
      while (weekStart <= viewEndDate) {
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);
        weeks.push({ start: new Date(weekStart), end: weekEnd });
        weekStart.setDate(weekStart.getDate() + 7);
      }
      
      return weeks.map((week, index) => (
        <div
          key={index}
          className="flex-shrink-0 w-24 text-center text-xs border-r py-2 bg-blue-50"
        >
          <div>Semana {index + 1}</div>
          <div className="text-gray-500 text-[10px]">
            {format(week.start, "dd/MM")} - {format(week.end, "dd/MM")}
          </div>
        </div>
      ));
    }
  };

  // Navegação
  const handleZoomIn = () => {
    if (zoomLevel < 3) {
      setZoomLevel(zoomLevel + 1);
      if (zoomLevel === 1) {
        // Mudando para semanas
        const newStart = new Date(viewStartDate);
        const dayOfWeek = newStart.getDay();
        const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        newStart.setDate(newStart.getDate() - daysToMonday);
        setViewStartDate(newStart);
        const newEnd = new Date(newStart);
        newEnd.setDate(newStart.getDate() + 60);
        setViewEndDate(newEnd);
      }
    }
  };

  const handleZoomOut = () => {
    if (zoomLevel > 1) {
      setZoomLevel(zoomLevel - 1);
      if (zoomLevel === 2) {
        // Mudando para dias
        setViewStartDate(new Date());
        const newEnd = new Date();
        newEnd.setDate(newEnd.getDate() + 60);
        setViewEndDate(newEnd);
      }
    }
  };

  const handlePanLeft = () => {
    const daysToPan = zoomLevel === 1 ? 14 : 28;
    setViewStartDate(subDays(viewStartDate, daysToPan));
    setViewEndDate(subDays(viewEndDate, daysToPan));
  };

  const handlePanRight = () => {
    const daysToPan = zoomLevel === 1 ? 14 : 28;
    setViewStartDate(addDays(viewStartDate, daysToPan));
    setViewEndDate(addDays(viewEndDate, daysToPan));
  };

  const handleResetView = () => {
    setViewStartDate(new Date());
    const newEnd = new Date();
    newEnd.setDate(newEnd.getDate() + 60);
    setViewEndDate(newEnd);
  };

  // Download Excel do Gantt
  const handleDownloadExcel = () => {
    const allTasks = getAllTasks();
    const filteredTasks = filterTasks(allTasks);
    
    if (filteredTasks.length === 0) {
      toast.error("Nenhuma atividade para exportar");
      return;
    }
    
    const exportData = filteredTasks.map(task => ({
      "Activity ID": task.taskId,
      "Disciplina": task.discipline,
      "Activity Name": task.taskName,
      "Data Início": format(task.startDate, "dd/MM/yyyy"),
      "Data Término": format(task.endDate, "dd/MM/yyyy"),
      "Duração (dias)": task.duration,
      "Avanço Físico (%)": task.physicalCompletePct,
      "Status": task.statusCode || "Em andamento",
    }));
    
    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Gantt");
    XLSX.writeFile(workbook, `gantt_${format(new Date(), "yyyy-MM-dd")}.xlsx`);
    toast.success("Gantt exportado com sucesso!");
  };

  const allTasks = getAllTasks();
  const filteredTasks = filterTasks(allTasks);
  
  // Coletar disciplinas disponíveis
  const disciplinesSet = new Set<string>();
  for (const task of allTasks) {
    disciplinesSet.add(task.discipline);
  }
  const disciplines = Array.from(disciplinesSet).sort();

  const disciplineNames: { [key: string]: string } = {
    "I": "IMPLANTAÇÃO",
    "C": "CONSTRUÇÃO CIVIL",
    "M": "MONTAGEM ELETROMECÂNICA",
    "O": "COMISSIONAMENTO",
    "E": "ESTRUTURAS",
    "H": "HIDRÁULICA",
    "EL": "ELÉTRICA",
    "MEC": "MECÂNICA",
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-full mx-auto space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Gantt</h1>
            <p className="text-gray-600">Visualize o cronograma de atividades</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleDownloadExcel}>
              <Download className="w-4 h-4 mr-2" />
              Exportar Excel
            </Button>
          </div>
        </div>

        {/* Filtros */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex-1 min-w-[200px]">
                <Label className="font-medium">Pesquisar:</Label>
                <div className="relative mt-1">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    type="text"
                    placeholder="Buscar por Activity ID ou Nome..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="w-64">
                <Label className="font-medium">Filtrar por Disciplina:</Label>
                <Select value={selectedDiscipline} onValueChange={setSelectedDiscipline}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Todas as Disciplinas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as Disciplinas</SelectItem>
                    {disciplines.map((discipline: string) => (
                      <SelectItem key={discipline} value={discipline}>
                        {discipline} - {disciplineNames[discipline] || discipline}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2 ml-auto">
                <Button variant="outline" size="sm" onClick={handleZoomOut}>
                  <ZoomOut className="w-4 h-4" />
                </Button>
                <Button variant="outline" size="sm" onClick={handleZoomIn}>
                  <ZoomIn className="w-4 h-4" />
                </Button>
                <Button variant="outline" size="sm" onClick={handlePanLeft}>
                  ←
                </Button>
                <Button variant="outline" size="sm" onClick={handleResetView}>
                  Hoje
                </Button>
                <Button variant="outline" size="sm" onClick={handlePanRight}>
                  →
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Informações de visualização */}
        <div className="text-sm text-gray-500 text-center">
          Visualizando: {format(viewStartDate, "dd/MM/yyyy")} a {format(viewEndDate, "dd/MM/yyyy")} | 
          Zoom: {zoomLevel === 1 ? "Dias" : zoomLevel === 2 ? "Semanas" : "Meses"} | 
          Atividades: {filteredTasks.length}
        </div>

        {/* Gantt */}
        {weeklyLoading ? (
          <Card>
            <CardContent className="py-8 text-center text-gray-500">
              Carregando cronograma...
            </CardContent>
          </Card>
        ) : filteredTasks.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-gray-500">
              Nenhuma atividade encontrada
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Cronograma de Atividades</CardTitle>
              <CardDescription>
                Barras azuis representam atividades, o preenchimento verde mostra o avanço físico
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <div className="min-w-[800px]">
                {/* Header das datas */}
                <div className="flex border-b bg-gray-50 sticky top-0 z-10">
                  <div className="w-80 flex-shrink-0 p-2 font-medium border-r bg-gray-50">
                    Atividade
                  </div>
                  <div className="flex-1 flex overflow-x-auto">
                    {renderHeader()}
                  </div>
                </div>
                
                {/* Linhas das atividades */}
                <div className="divide-y">
                  {filteredTasks.map((task) => {
                    const { left, width } = calculateBarPosition(task.startDate, task.endDate);
                    const progressPercent = task.physicalCompletePct;
                    
                    return (
                      <div key={task.id} className="flex hover:bg-gray-50">
                        {/* Coluna da atividade */}
                        <div className="w-80 flex-shrink-0 p-2 border-r">
                          <div className="font-mono text-xs text-gray-500">{task.taskId}</div>
                          <div className="font-medium text-sm truncate" title={task.taskName}>
                            {task.taskName}
                          </div>
                          <div className="flex justify-between text-xs text-gray-400 mt-1">
                            <span>{format(task.startDate, "dd/MM/yyyy")}</span>
                            <span>→</span>
                            <span>{format(task.endDate, "dd/MM/yyyy")}</span>
                          </div>
                          <div className="text-xs text-blue-600 mt-1">
                            {progressPercent}% concluído
                          </div>
                        </div>
                        
                        {/* Coluna do Gantt */}
                        <div className="flex-1 relative min-h-[80px]">
                          {/* Linha de grade */}
                          <div className="absolute inset-0 flex">
                            {zoomLevel === 1 && Array.from({ length: 61 }).map((_, i) => (
                              <div key={i} className="flex-1 border-r border-gray-100" />
                            ))}
                          </div>
                          
                          {/* Barra da atividade */}
                          <div
                            className="absolute top-2 h-12 rounded-md overflow-hidden transition-all"
                            style={{ left, width, backgroundColor: "#3b82f6" }}
                          >
                            {/* Barra de progresso */}
                            <div
                              className="absolute left-0 top-0 h-full bg-green-500 opacity-70"
                              style={{ width: `${progressPercent}%` }}
                            />
                            {/* Tooltip ao passar mouse */}
                            <div className="absolute inset-0 flex items-center justify-center text-white text-xs font-medium opacity-0 hover:opacity-100 transition-opacity bg-black bg-opacity-50">
                              {task.taskId} - {progressPercent}%
                            </div>
                          </div>
                          
                          {/* Marcador de hoje */}
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-20"
                            style={{
                              left: `${(differenceInDays(new Date(), viewStartDate) / differenceInDays(viewEndDate, viewStartDate)) * 100}%`,
                            }}
                          />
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