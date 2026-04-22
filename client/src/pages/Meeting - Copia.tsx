import { useState, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertCircle, Edit2, Trash2, Download, ChevronLeft, ChevronRight, Calendar, RotateCcw, Ban, AlertTriangle, Search, Trash } from "lucide-react";
import { format, isBefore, isAfter } from "date-fns";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { TaskComments } from "@/components/meeting/TaskComments";
import { WeeklyAdvanceModal } from "@/components/meeting/WeeklyAdvanceModal";

// Função para formatar moeda em Real Brasileiro
const formatCurrency = (value: number): string => {
  if (value === undefined || value === null) return "R$ 0,00";
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

export default function Meeting() {
  const [, setLocation] = useLocation();
  const [currentWeek, setCurrentWeek] = useState("1");
  const [gotoWeekInput, setGotoWeekInput] = useState("");
  const [selectedDiscipline, setSelectedDiscipline] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const [selectedTasksForExclusion, setSelectedTasksForExclusion] = useState<Set<number>>(new Set());
  const [weekSelectedState, setWeekSelectedState] = useState<Map<number, boolean>>(new Map());
  
  // Estados para modais
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showExcludeModal, setShowExcludeModal] = useState(false);
  const [showExcludedListModal, setShowExcludedListModal] = useState(false);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [showBulkExcludeConfirmModal, setShowBulkExcludeConfirmModal] = useState(false);
  const [restoreTask, setRestoreTask] = useState<any>(null);
  
  // Estado para o modal de avanço semanal
  const [selectedWeekForProgress, setSelectedWeekForProgress] = useState<{ startDate: Date; endDate: Date; weekNumber: number } | null>(null);
  
  // Estados para formulários
  const [excludeForm, setExcludeForm] = useState({ reason: "" });
  const [holidayForm, setHolidayForm] = useState({ holidayDate: "", name: "", description: "" });
  const [restoreForm, setRestoreForm] = useState({ newStartDate: "", newEndDate: "" });
  const [rescheduleForm, setRescheduleForm] = useState({ newStartDate: "", newEndDate: "", reason: "" });
  const [bulkExcludeReason, setBulkExcludeReason] = useState("");

  // Queries
  const { data: weeklyData, error: weeklyError, isLoading: weeklyLoading, refetch: refetchWeekly } = trpc.meeting.getWeeklyPlanning.useQuery(
    { startWeek: parseInt(currentWeek) },
    { retry: false }
  );

  const { data: excludedTasks, refetch: refetchExcluded, isLoading: excludedLoading } = trpc.meeting.getExcludedTasks.useQuery(
    {},
    { 
      enabled: true,
      refetchOnMount: true,
      refetchOnWindowFocus: true,
      staleTime: 0,
      gcTime: 0,
    }
  );
  
  const { data: holidays, refetch: refetchHolidays } = trpc.meeting.getHolidays.useQuery({});
  const { data: reschedulingHistory, refetch: refetchHistory } = trpc.meeting.getReschedulingHistory.useQuery({});

  // Mutations
  const recordProgressMutation = trpc.meeting.recordDailyProgress.useMutation({
    onSuccess: () => {
      toast.success("Avanço registrado com sucesso");
      setShowProgressModal(false);
      setSelectedTask(null);
      setSelectedWeekForProgress(null);
      refetchWeekly();
    },
    onError: (error: any) => {
      toast.error(`Erro ao registrar avanço: ${error.message}`);
      console.error("Erro detalhado:", error);
    },
  });

  const excludeTaskMutation = trpc.meeting.excludeTask.useMutation({
    onSuccess: async (data) => {
      toast.success(data.message);
      setShowExcludeModal(false);
      setExcludeForm({ reason: "" });
      setSelectedTask(null);
      
      await refetchWeekly();
      await new Promise(resolve => setTimeout(resolve, 100));
      await refetchExcluded();
      await new Promise(resolve => setTimeout(resolve, 100));
      await refetchWeekly();
      
      console.log("Dados recarregados após exclusão");
    },
    onError: (error: any) => {
      toast.error(`Erro ao excluir: ${error.message}`);
      console.error("Erro detalhado:", error);
    },
  });

  const excludeMultipleTasksMutation = trpc.meeting.excludeMultipleTasks.useMutation({
    onSuccess: async (data) => {
      toast.success(data.message);
      setShowBulkExcludeConfirmModal(false);
      setBulkExcludeReason("");
      setSelectedTasksForExclusion(new Set());
      setWeekSelectedState(new Map());
      
      await refetchWeekly();
      await new Promise(resolve => setTimeout(resolve, 100));
      await refetchExcluded();
      await new Promise(resolve => setTimeout(resolve, 100));
      await refetchWeekly();
      
      console.log("Dados recarregados após exclusão em massa");
    },
    onError: (error: any) => {
      toast.error(`Erro ao excluir atividades: ${error.message}`);
      console.error("Erro detalhado:", error);
    },
  });

  const restoreTaskMutation = trpc.meeting.restoreTask.useMutation({
    onSuccess: async () => {
      toast.success("Atividade reprogramada com sucesso");
      setShowRestoreModal(false);
      setRestoreForm({ newStartDate: "", newEndDate: "" });
      await refetchWeekly();
      await refetchExcluded();
    },
    onError: (error: any) => {
      toast.error(`Erro ao reprogramar: ${error.message}`);
    },
  });

  const rescheduleTaskMutation = trpc.meeting.rescheduleTask.useMutation({
    onSuccess: async (data) => {
      toast.success(data.message);
      setShowRescheduleModal(false);
      setRescheduleForm({ newStartDate: "", newEndDate: "", reason: "" });
      setSelectedTask(null);
      await refetchWeekly();
      await refetchExcluded();
      await refetchHistory();
      console.log("Atividade reprogramada com sucesso");
    },
    onError: (error: any) => {
      toast.error(`Erro ao reprogramar: ${error.message}`);
      console.error("Erro detalhado:", error);
    },
  });

  const addHolidayMutation = trpc.meeting.addHoliday.useMutation({
    onSuccess: () => {
      toast.success("Feriado adicionado com sucesso");
      setShowHolidayModal(false);
      setHolidayForm({ holidayDate: "", name: "", description: "" });
      refetchWeekly();
      refetchHolidays();
    },
    onError: (error: any) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  // Redirecionar se não houver projeto
  useEffect(() => {
    if (weeklyError && weeklyError.message?.includes("Nenhum projeto")) {
      setLocation("/admin");
    }
  }, [weeklyError, setLocation]);

  // Função para ir para uma semana específica
  const handleGotoWeek = () => {
    const weekNum = parseInt(gotoWeekInput);
    if (!isNaN(weekNum) && weekNum >= 1) {
      setCurrentWeek(weekNum.toString());
      setGotoWeekInput("");
      setSelectedTasksForExclusion(new Set());
      setWeekSelectedState(new Map());
    } else {
      toast.error("Digite uma semana válida (número positivo)");
    }
  };

  // Funções para seleção em massa
  const toggleTaskSelection = (taskId: number) => {
    setSelectedTasksForExclusion(prev => {
      const newSet = new Set(prev);
      if (newSet.has(taskId)) {
        newSet.delete(taskId);
      } else {
        newSet.add(taskId);
      }
      return newSet;
    });
  };

  const toggleWeekSelection = (weekNumber: number, taskIds: number[]) => {
    const allSelected = weekSelectedState.get(weekNumber) || false;
    setSelectedTasksForExclusion(prev => {
      const newSet = new Set(prev);
      if (!allSelected) {
        taskIds.forEach(id => newSet.add(id));
      } else {
        taskIds.forEach(id => newSet.delete(id));
      }
      return newSet;
    });
    setWeekSelectedState(prev => {
      const newMap = new Map(prev);
      newMap.set(weekNumber, !allSelected);
      return newMap;
    });
  };

  const handleBulkExclude = () => {
    if (selectedTasksForExclusion.size === 0) {
      toast.error("Selecione pelo menos uma atividade para excluir");
      return;
    }
    setShowBulkExcludeConfirmModal(true);
  };

  const confirmBulkExclude = async () => {
    await excludeMultipleTasksMutation.mutateAsync({
      projectId: 1,
      taskIds: Array.from(selectedTasksForExclusion),
      reason: bulkExcludeReason || "Exclusão em massa da programação",
    });
  };

  // Handler para avanço semanal
  const handleWeeklyAdvance = async (dailyAdvances: { date: string; percent: number }[], notes: string) => {
    if (!selectedTask) return;
    
    const totalWeekPercent = dailyAdvances.reduce((sum, d) => sum + d.percent, 0);
    
    if (totalWeekPercent === 0) {
      toast.error("Informe pelo menos um percentual de avanço");
      return;
    }
    
    await recordProgressMutation.mutateAsync({
      projectId: 1,
      taskId: selectedTask.id,
      progressDate: new Date(),
      actualPercent: totalWeekPercent,
      notes: `Avanço semanal (${selectedWeekForProgress?.weekNumber}ª semana): ${dailyAdvances.map(d => `${d.date}: ${d.percent}%`).join(', ')}. ${notes}`,
    });
  };

  // Extrair disciplina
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

  const isValidDiscipline = (discipline: string): boolean => {
    const invalidDisciplines = ["Z", "P", "S"];
    return !invalidDisciplines.includes(discipline);
  };

  const getTaskAlert = (task: any) => {
    const today = new Date();
    const endDate = new Date(task.finishDate);
    const blFinishDate = weeklyData?.weeks?.[5]?.weekEndDate;
    
    if (isBefore(endDate, today) && task.physicalCompletePct < 100) {
      return {
        type: "danger",
        message: `Data término (${format(endDate, "dd/MM/yyyy")}) já passou!`,
      };
    }
    
    if (blFinishDate && isAfter(endDate, blFinishDate)) {
      return {
        type: "warning",
        message: `Término (${format(endDate, "dd/MM/yyyy")}) após BL Project Finish!`,
      };
    }
    
    return null;
  };

  const handleExcludeTask = async () => {
    if (!selectedTask) return;
    
    await excludeTaskMutation.mutateAsync({
      projectId: 1,
      taskId: selectedTask.id,
      reason: excludeForm.reason,
    });
  };

  const handleRestoreTask = async () => {
    if (!restoreTask) return;
    
    await restoreTaskMutation.mutateAsync({
      projectId: 1,
      taskId: restoreTask.taskId,
      newStartDate: restoreForm.newStartDate ? new Date(restoreForm.newStartDate) : undefined,
      newEndDate: restoreForm.newEndDate ? new Date(restoreForm.newEndDate) : undefined,
    });
  };

  const handleRescheduleTask = async () => {
    if (!selectedTask) return;
    
    if (!rescheduleForm.newStartDate || !rescheduleForm.newEndDate) {
      toast.error("Informe as novas datas");
      return;
    }
    
    const newStart = new Date(rescheduleForm.newStartDate);
    const newEnd = new Date(rescheduleForm.newEndDate);
    
    if (newStart >= newEnd) {
      toast.error("Data de início deve ser anterior à data de término");
      return;
    }
    
    await rescheduleTaskMutation.mutateAsync({
      projectId: 1,
      taskId: selectedTask.id,
      newStartDate: newStart,
      newEndDate: newEnd,
      reason: rescheduleForm.reason,
      notes: `Reprogramação solicitada. Avanço atual: ${selectedTask.physicalCompletePct}%`,
    });
  };

  const handleAddHoliday = async () => {
    if (!holidayForm.holidayDate || !holidayForm.name) {
      toast.error("Preencha a data e nome do feriado");
      return;
    }
    
    await addHolidayMutation.mutateAsync({
      projectId: 1,
      holidayDate: new Date(holidayForm.holidayDate),
      name: holidayForm.name,
      description: holidayForm.description,
    });
  };

  const handleDownloadExcel = async () => {
    if (!weeklyData?.weeks) {
      toast.error("Nenhum dado para exportar");
      return;
    }

    // Buscar comentários para todas as atividades
    const commentsMap = new Map<number, string>();
    
    for (const week of weeklyData.weeks) {
      for (const task of week.tasks) {
        const discipline = extractDiscipline(task.activityId);
        if (!isValidDiscipline(discipline)) continue;
        
        try {
          const comments = await trpc.taskComment.getComments.fetch({ taskId: task.id });
          if (comments && comments.length > 0) {
            const commentsText = comments.map((c: any) => 
              `${c.user_name} (${format(new Date(c.created_at), "dd/MM/yyyy HH:mm")}): ${c.comment}`
            ).join("\n");
            commentsMap.set(task.id, commentsText);
          }
        } catch (error) {
          console.error("Erro ao buscar comentários:", error);
        }
      }
    }

    const exportData: any[] = [];
    
    for (const week of weeklyData.weeks) {
      for (const task of week.tasks) {
        const discipline = extractDiscipline(task.activityId);
        if (!isValidDiscipline(discipline)) continue;
        
        const comments = commentsMap.get(task.id) || "";
        
        exportData.push({
          "Semana do Contrato": week.weekNumber,
          "Início da Semana": format(new Date(week.weekStartDate), "dd/MM/yyyy"),
          "Término da Semana": format(new Date(week.weekEndDate), "dd/MM/yyyy"),
          "Activity ID": task.activityId,
          "Disciplina": discipline,
          "Activity Name": task.activityName,
          "Data Início": task.startDate ? format(new Date(task.startDate), "dd/MM/yyyy") : "",
          "Data Término": task.finishDate ? format(new Date(task.finishDate), "dd/MM/yyyy") : "",
          "Programado Semana (%)": task.plannedPercent?.toFixed(2) || "0",
          "Realizado Semana (%)": task.actualPercent?.toFixed(2) || "0",
          "Avanço Total (%)": task.physicalCompletePct?.toFixed(2) || "0",
          "Pontos Orçados": task.budgetedPoints?.toLocaleString('pt-BR') || "0",
          "Pontos Realizados": task.actualPoints?.toLocaleString('pt-BR') || "0",
          "Valor Total (R$)": formatCurrency(task.totalValue || 0),
          "Valor Programado Semana (R$)": formatCurrency(task.plannedCostForWeek || 0),
          "Valor Realizado Semana (R$)": formatCurrency(task.actualCostForWeek || 0),
          "Desvio (%)": task.deviation?.toFixed(2) || "0",
          "Status": task.status || "planned",
          "Alerta": getTaskAlert(task)?.message || "",
          "Comentários": comments,
        });
      }
    }

    if (exportData.length === 0) {
      toast.error("Nenhuma atividade válida para exportar");
      return;
    }

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Programacao Semanal");
    
    // Ajustar largura das colunas
    const maxWidth = 30;
    worksheet["!cols"] = Object.keys(exportData[0]).map(() => ({ wch: maxWidth }));
    
    XLSX.writeFile(workbook, `programacao_semanal_semana_${currentWeek}.xlsx`);
    toast.success("Excel exportado com sucesso!");
  };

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

  const getAvailableDisciplines = (): string[] => {
    if (!weeklyData?.weeks) return [];
    const disciplinesSet = new Set<string>();
    for (const week of weeklyData.weeks) {
      for (const task of week.tasks) {
        const discipline = extractDiscipline(task.activityId);
        if (isValidDiscipline(discipline)) {
          disciplinesSet.add(discipline);
        }
      }
    }
    return Array.from(disciplinesSet).sort();
  };

  const availableDisciplines = getAvailableDisciplines();
  const weeks = weeklyData?.weeks || [];

  // Calcular total de atividades filtradas
  const totalFilteredTasks = weeks.reduce((total, week) => {
    const filtered = week.tasks.filter((task: any) => {
      const discipline = extractDiscipline(task.activityId);
      const isValid = isValidDiscipline(discipline);
      const matchesDiscipline = selectedDiscipline === "all" || discipline === selectedDiscipline;
      const matchesSearch = searchTerm === "" || 
        task.activityId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        task.activityName?.toLowerCase().includes(searchTerm.toLowerCase());
      return isValid && matchesDiscipline && matchesSearch;
    });
    return total + filtered.length;
  }, 0);

  // Obter totais das 6 semanas
  const totalPlannedCost6Weeks = weeklyData?.totalPlannedCost6Weeks || 0;
  const totalActualCost6Weeks = weeklyData?.totalActualCost6Weeks || 0;
  const totalBudgetedPoints6Weeks = weeklyData?.totalBudgetedPoints6Weeks || 0;
  const totalActualPoints6Weeks = weeklyData?.totalActualPoints6Weeks || 0;
  const totalDeviation6Weeks = totalPlannedCost6Weeks > 0 
    ? ((totalActualCost6Weeks - totalPlannedCost6Weeks) / totalPlannedCost6Weeks) * 100 
    : 0;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Programação Semanal</h1>
            <p className="text-gray-600">Gerencie a programação de 6 semanas e avanços físicos</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {selectedTasksForExclusion.size > 0 && (
              <Button variant="destructive" onClick={handleBulkExclude}>
                <Trash className="w-4 h-4 mr-2" />
                Excluir Selecionados ({selectedTasksForExclusion.size})
              </Button>
            )}
            <Button variant="outline" onClick={handleDownloadExcel}>
              <Download className="w-4 h-4 mr-2" />
              Exportar Excel
            </Button>
            <Button variant="outline" onClick={async () => {
              console.log("Abrindo modal de excluídos, recarregando dados...");
              await refetchExcluded();
              setShowExcludedListModal(true);
            }}>
              <Ban className="w-4 h-4 mr-2" />
              Atividades Excluídas
              {excludedTasks && excludedTasks.length > 0 && (
                <span className="ml-1 bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5">
                  {excludedTasks.length}
                </span>
              )}
            </Button>
            <Button variant="outline" onClick={() => setShowHolidayModal(true)}>
              <Calendar className="w-4 h-4 mr-2" />
              Feriados
            </Button>
          </div>
        </div>

        {/* Navegação de Semanas */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentWeek(String(Math.max(1, parseInt(currentWeek) - 1)))}
                disabled={parseInt(currentWeek) === 1}
              >
                <ChevronLeft className="w-4 h-4 mr-2" />
                Semana Anterior
              </Button>
              
              <div className="text-center">
                <span className="text-lg font-semibold">
                  Semanas {currentWeek} a {parseInt(currentWeek) + 5} do Contrato
                </span>
                <p className="text-sm text-gray-500">
                  Total de atividades: {totalFilteredTasks}
                </p>
              </div>
              
              <div className="flex gap-2">
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    placeholder="Ir para semana"
                    value={gotoWeekInput}
                    onChange={(e) => setGotoWeekInput(e.target.value)}
                    className="w-32"
                    min="1"
                  />
                  <Button variant="outline" size="sm" onClick={handleGotoWeek}>
                    Ir
                  </Button>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentWeek(String(parseInt(currentWeek) + 1))}
                >
                  Próxima Semana
                  <ChevronRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Cards de Resumo das 6 Semanas */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Total Planejado (6 Semanas)</p>
                <p className="text-2xl font-bold text-blue-600">{formatCurrency(totalPlannedCost6Weeks)}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Total Realizado (6 Semanas)</p>
                <p className="text-2xl font-bold text-green-600">{formatCurrency(totalActualCost6Weeks)}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Desvio Acumulado</p>
                <p className={`text-2xl font-bold ${totalDeviation6Weeks >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {totalDeviation6Weeks >= 0 ? '+' : ''}{totalDeviation6Weeks.toFixed(2)}%
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <p className="text-sm text-gray-500">Pontos Totais (6 Semanas)</p>
                <p className="text-2xl font-bold text-purple-600">
                  {totalBudgetedPoints6Weeks.toLocaleString('pt-BR')}
                </p>
                <p className="text-xs text-gray-400">Orçados: {totalBudgetedPoints6Weeks.toLocaleString('pt-BR')}</p>
                <p className="text-xs text-green-600">Realizados: {totalActualPoints6Weeks.toLocaleString('pt-BR')}</p>
              </div>
            </CardContent>
          </Card>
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
                    {availableDisciplines.map((discipline: string) => (
                      <SelectItem key={discipline} value={discipline}>
                        {discipline} - {disciplineNames[discipline] || discipline}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Lista de Atividades por Semana */}
        {weeklyLoading ? (
          <Card>
            <CardContent className="py-8 text-center text-gray-500">
              Carregando atividades...
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {weeks.map((week: any) => {
              const filteredTasks = week.tasks.filter((task: any) => {
                const discipline = extractDiscipline(task.activityId);
                const isValid = isValidDiscipline(discipline);
                const matchesDiscipline = selectedDiscipline === "all" || discipline === selectedDiscipline;
                const matchesSearch = searchTerm === "" || 
                  task.activityId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  task.activityName?.toLowerCase().includes(searchTerm.toLowerCase());
                return isValid && matchesDiscipline && matchesSearch;
              });

              if (filteredTasks.length === 0) return null;

              const weekTaskIds = filteredTasks.map((t: any) => t.id);
              const isWeekSelected = weekSelectedState.get(week.weekNumber) || false;
              const selectedCount = weekTaskIds.filter(id => selectedTasksForExclusion.has(id)).length;

              return (
                <Card key={week.weekNumber}>
                  <CardHeader className="bg-blue-50 rounded-t-lg">
                    <div className="flex justify-between items-center flex-wrap gap-4">
                      <div>
                        <CardTitle className="text-blue-900">
                          Semana {week.weekNumber} do Contrato
                        </CardTitle>
                        <CardDescription>
                          {format(new Date(week.weekStartDate), "dd/MM/yyyy")} - {format(new Date(week.weekEndDate), "dd/MM/yyyy")}
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <p className="text-xs text-blue-700">Programado</p>
                          <p className="text-sm font-bold text-blue-800">{formatCurrency(week.weekPlannedCost || 0)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-green-700">Realizado</p>
                          <p className="text-sm font-bold text-green-800">{formatCurrency(week.weekActualCost || 0)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-gray-500">Atividades</p>
                          <p className="text-sm font-bold">{filteredTasks.length}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id={`select-week-${week.weekNumber}`}
                            checked={isWeekSelected}
                            onCheckedChange={() => toggleWeekSelection(week.weekNumber, weekTaskIds)}
                          />
                          <label
                            htmlFor={`select-week-${week.weekNumber}`}
                            className="text-sm text-blue-700 cursor-pointer"
                          >
                            {selectedCount > 0 ? `${selectedCount} selecionada(s)` : "Selecionar todas"}
                          </label>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <div className="space-y-3">
                      {filteredTasks.map((task: any) => {
                        const alert = getTaskAlert(task);
                        const discipline = extractDiscipline(task.activityId);
                        const isSelected = selectedTasksForExclusion.has(task.id);
                        return (
                          <div
                            key={task.id}
                            className={`border rounded-lg p-4 transition-all ${
                              isSelected ? "bg-blue-50 border-blue-300" :
                              alert?.type === "danger" ? "bg-red-50 border-red-300" :
                              alert?.type === "warning" ? "bg-yellow-50 border-yellow-300" :
                              "hover:bg-gray-50"
                            }`}
                          >
                            <div className="flex justify-between items-start flex-wrap gap-4">
                              <div className="flex items-start gap-3 flex-1 min-w-[200px]">
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={() => toggleTaskSelection(task.id)}
                                  className="mt-1"
                                />
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-sm bg-gray-100 px-2 py-1 rounded">
                                      {task.activityId}
                                    </span>
                                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                                      {discipline} - {disciplineNames[discipline] || discipline}
                                    </span>
                                    <span className="font-medium">{task.activityName}</span>
                                    {alert && (
                                      <div className={`flex items-center gap-1 text-xs ${
                                        alert.type === "danger" ? "text-red-600" : "text-yellow-600"
                                      }`}>
                                        <AlertTriangle className="w-3 h-3" />
                                        {alert.message}
                                      </div>
                                    )}
                                  </div>
                                  <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                    <div>
                                      <span className="text-gray-500">Período:</span>
                                      <span className="ml-2">
                                        {task.startDate ? format(new Date(task.startDate), "dd/MM/yyyy") : "N/A"} - {task.finishDate ? format(new Date(task.finishDate), "dd/MM/yyyy") : "N/A"}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Programado:</span>
                                      <span className="ml-2 font-medium text-blue-600">
                                        {task.plannedPercent?.toFixed(2) || 0}%
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Realizado:</span>
                                      <span className="ml-2 font-medium text-green-600">
                                        {task.actualPercent?.toFixed(2) || 0}%
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Avanço Total:</span>
                                      <span className="ml-2 font-medium">
                                        {task.physicalCompletePct?.toFixed(2) || 0}%
                                      </span>
                                    </div>
                                  </div>
                                  
                                  {/* Barra de progresso */}
                                  <div className="mt-3">
                                    <div className="w-full bg-gray-200 rounded-full h-2 relative">
                                      <div
                                        className="bg-blue-600 h-2 rounded-full absolute left-0 top-0"
                                        style={{ width: `${Math.min(100, task.plannedPercent || 0)}%` }}
                                      />
                                      <div
                                        className="bg-green-600 h-2 rounded-full absolute left-0 top-0 opacity-70"
                                        style={{ width: `${Math.min(100, task.actualPercent || 0)}%` }}
                                      />
                                    </div>
                                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                                      <span>Programado: {task.plannedPercent?.toFixed(1) || 0}%</span>
                                      <span>Realizado: {task.actualPercent?.toFixed(1) || 0}%</span>
                                      <span>Desvio: {(task.deviation || 0).toFixed(1)}%</span>
                                    </div>
                                  </div>

                                  {/* Valores e Pontos */}
                                  <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs border-t pt-2">
                                    <div>
                                      <span className="text-gray-500">Pontos Orçados:</span>
                                      <span className="ml-2 font-medium text-purple-600">
                                        {task.budgetedPoints?.toLocaleString('pt-BR') || 0}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Pontos Realizados:</span>
                                      <span className="ml-2 font-medium text-green-600">
                                        {task.actualPoints?.toLocaleString('pt-BR') || 0}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Valor Total:</span>
                                      <span className="ml-2 font-medium text-purple-600">
                                        {formatCurrency(task.totalValue || 0)}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Realizado:</span>
                                      <span className="ml-2 font-medium text-green-600">
                                        {formatCurrency(task.actualValue || 0)}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Comentários da Tarefa */}
                                  <TaskComments taskId={task.id} taskName={task.activityName} />
                                </div>
                              </div>
                              
                              <div className="flex gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedTask(task);
                                    setSelectedWeekForProgress({
                                      startDate: new Date(week.weekStartDate),
                                      endDate: new Date(week.weekEndDate),
                                      weekNumber: week.weekNumber,
                                    });
                                    setShowProgressModal(true);
                                  }}
                                >
                                  <Edit2 className="w-4 h-4 mr-1" />
                                  Avanço
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedTask(task);
                                    setShowRescheduleModal(true);
                                  }}
                                  className="text-blue-600 hover:text-blue-700"
                                >
                                  <Calendar className="w-4 h-4 mr-1" />
                                  Reprogramar
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedTask(task);
                                    setShowExcludeModal(true);
                                  }}
                                  className="text-red-600 hover:text-red-700"
                                >
                                  <Ban className="w-4 h-4 mr-1" />
                                  Excluir
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            
            {weeks.length === 0 && (
              <Card>
                <CardContent className="py-8 text-center text-gray-500">
                  Nenhuma atividade encontrada para as semanas selecionadas.
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* Modal: Registrar Avanço Semanal */}
      {selectedTask && selectedWeekForProgress && (
        <WeeklyAdvanceModal
          open={showProgressModal}
          onOpenChange={setShowProgressModal}
          task={selectedTask}
          weekStartDate={selectedWeekForProgress.startDate}
          weekEndDate={selectedWeekForProgress.endDate}
          onSave={handleWeeklyAdvance}
        />
      )}

      {/* Modal: Excluir Atividade */}
      <Dialog open={showExcludeModal} onOpenChange={setShowExcludeModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir da Programação</DialogTitle>
            <DialogDescription>
              {selectedTask?.activityId} - {selectedTask?.activityName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Motivo da Exclusão</Label>
              <Textarea
                placeholder="Informe o motivo da exclusão..."
                value={excludeForm.reason}
                onChange={(e) => setExcludeForm({ reason: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowExcludeModal(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleExcludeTask} disabled={excludeTaskMutation.isPending}>
                {excludeTaskMutation.isPending ? "Excluindo..." : "Confirmar Exclusão"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Exclusão em Massa */}
      <Dialog open={showBulkExcludeConfirmModal} onOpenChange={setShowBulkExcludeConfirmModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar Exclusão em Massa</DialogTitle>
            <DialogDescription>
              Você está prestes a excluir {selectedTasksForExclusion.size} atividade(s) da programação.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Motivo da Exclusão (opcional)</Label>
              <Textarea
                placeholder="Informe o motivo da exclusão em massa..."
                value={bulkExcludeReason}
                onChange={(e) => setBulkExcludeReason(e.target.value)}
              />
            </div>
            <div className="bg-yellow-50 p-3 rounded-lg">
              <p className="text-sm text-yellow-800">
                ⚠️ Esta ação não pode ser desfeita. As atividades serão movidas para a lista de excluídos.
              </p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowBulkExcludeConfirmModal(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={confirmBulkExclude} disabled={excludeMultipleTasksMutation.isPending}>
                {excludeMultipleTasksMutation.isPending ? "Excluindo..." : `Confirmar Exclusão (${selectedTasksForExclusion.size})`}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Reprogramar Atividade Diretamente */}
      <Dialog open={showRescheduleModal} onOpenChange={setShowRescheduleModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reprogramar Atividade</DialogTitle>
            <DialogDescription>
              {selectedTask?.activityId} - {selectedTask?.activityName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="bg-blue-50 p-3 rounded-lg">
              <p className="text-sm text-blue-800">
                <strong>Avanço atual:</strong> {selectedTask?.physicalCompletePct?.toFixed(2) || 0}%
              </p>
              <p className="text-sm text-blue-800 mt-1">
                <strong>Período atual:</strong> {selectedTask?.startDate ? format(new Date(selectedTask.startDate), "dd/MM/yyyy") : "N/A"} - {selectedTask?.finishDate ? format(new Date(selectedTask.finishDate), "dd/MM/yyyy") : "N/A"}
              </p>
            </div>
            <div>
              <Label>Nova Data de Início *</Label>
              <Input
                type="date"
                value={rescheduleForm.newStartDate}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, newStartDate: e.target.value })}
              />
            </div>
            <div>
              <Label>Nova Data de Término *</Label>
              <Input
                type="date"
                value={rescheduleForm.newEndDate}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, newEndDate: e.target.value })}
              />
            </div>
            <div>
              <Label>Motivo da Reprogramação</Label>
              <Textarea
                placeholder="Informe o motivo da reprogramação..."
                value={rescheduleForm.reason}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, reason: e.target.value })}
              />
            </div>
            <div className="text-xs text-gray-500">
              <p>⚠️ O percentual já realizado ({selectedTask?.physicalCompletePct?.toFixed(2) || 0}%) será mantido.</p>
              <p>📊 O percentual restante será redistribuído pelas novas datas.</p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowRescheduleModal(false)}>
                Cancelar
              </Button>
              <Button onClick={handleRescheduleTask} disabled={rescheduleTaskMutation.isPending} className="bg-blue-600 hover:bg-blue-700">
                {rescheduleTaskMutation.isPending ? "Reprogramando..." : "Confirmar Reprogramação"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Lista de Atividades Excluídas */}
      <Dialog open={showExcludedListModal} onOpenChange={setShowExcludedListModal}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Atividades Excluídas da Programação</DialogTitle>
            <DialogDescription>
              Atividades que foram removidas da programação semanal
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {excludedTasks && excludedTasks.length > 0 ? (
              excludedTasks.map((excluded: any) => (
                <div key={excluded.id} className="border rounded-lg p-3">
                  <div className="flex justify-between items-start flex-wrap gap-4">
                    <div>
                      <p className="font-medium">{excluded.task?.taskCode} - {excluded.task?.taskName}</p>
                      <p className="text-sm text-gray-500 mt-1">
                        Excluído em: {format(new Date(excluded.excludedAt), "dd/MM/yyyy HH:mm")}
                      </p>
                      <p className="text-sm text-gray-600 mt-1">
                        Motivo: {excluded.reason}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setRestoreTask(excluded);
                        setRestoreForm({
                          newStartDate: excluded.originalStartDate ? format(new Date(excluded.originalStartDate), "yyyy-MM-dd") : "",
                          newEndDate: excluded.originalEndDate ? format(new Date(excluded.originalEndDate), "yyyy-MM-dd") : "",
                        });
                        setShowExcludedListModal(false);
                        setShowRestoreModal(true);
                      }}
                    >
                      <RotateCcw className="w-4 h-4 mr-1" />
                      Reprogramar
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-center text-gray-500 py-8">Nenhuma atividade excluída</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Reprogramar Atividade Excluída */}
      <Dialog open={showRestoreModal} onOpenChange={setShowRestoreModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reprogramar Atividade Excluída</DialogTitle>
            <DialogDescription>
              {restoreTask?.task?.taskCode} - {restoreTask?.task?.taskName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nova Data de Início</Label>
              <Input
                type="date"
                value={restoreForm.newStartDate}
                onChange={(e) => setRestoreForm({ ...restoreForm, newStartDate: e.target.value })}
              />
            </div>
            <div>
              <Label>Nova Data de Término</Label>
              <Input
                type="date"
                value={restoreForm.newEndDate}
                onChange={(e) => setRestoreForm({ ...restoreForm, newEndDate: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowRestoreModal(false)}>
                Cancelar
              </Button>
              <Button onClick={handleRestoreTask} disabled={restoreTaskMutation.isPending}>
                {restoreTaskMutation.isPending ? "Reprogramando..." : "Confirmar Reprogramação"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Adicionar Feriado */}
      <Dialog open={showHolidayModal} onOpenChange={setShowHolidayModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Gerenciar Feriados</DialogTitle>
            <DialogDescription>
              Adicione feriados que não serão considerados como dias úteis
            </DialogDescription>
          </DialogHeader>
          
          {holidays && holidays.length > 0 && (
            <div className="mb-4">
              <Label>Feriados Cadastrados</Label>
              <div className="mt-2 space-y-2 max-h-40 overflow-y-auto">
                {holidays.map((holiday: any) => (
                  <div key={holiday.id} className="flex justify-between items-center text-sm bg-gray-50 p-2 rounded">
                    <span>{format(new Date(holiday.holidayDate), "dd/MM/yyyy")} - {holiday.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          <div className="border-t pt-4">
            <Label>Adicionar Novo Feriado</Label>
            <div className="space-y-3 mt-2">
              <div>
                <Input
                  type="date"
                  value={holidayForm.holidayDate}
                  onChange={(e) => setHolidayForm({ ...holidayForm, holidayDate: e.target.value })}
                />
              </div>
              <div>
                <Input
                  type="text"
                  placeholder="Nome do feriado (ex: Carnaval)"
                  value={holidayForm.name}
                  onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
                />
              </div>
              <div>
                <Textarea
                  placeholder="Descrição (opcional)"
                  value={holidayForm.description}
                  onChange={(e) => setHolidayForm({ ...holidayForm, description: e.target.value })}
                />
              </div>
              <Button onClick={handleAddHoliday} disabled={addHolidayMutation.isPending} className="w-full">
                {addHolidayMutation.isPending ? "Adicionando..." : "Adicionar Feriado"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}