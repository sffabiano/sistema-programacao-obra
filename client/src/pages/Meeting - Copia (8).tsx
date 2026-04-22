// client/src/pages/Meeting.tsx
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertCircle, Edit2, Trash2, Download, ChevronLeft, ChevronRight, Calendar, RotateCcw, Ban, AlertTriangle, Search, Trash, Plus, BellRing } from "lucide-react";
import { format, isBefore, isAfter } from "date-fns";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { TaskComments } from "@/components/meeting/TaskComments";
import { WeeklyAdvanceModal } from "@/components/meeting/WeeklyAdvanceModal";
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

// Função SIMPLES para formatar data - SEM conversão de fuso horário
const formatDateSimple = (date: string | Date | null | undefined): string => {
  if (!date) return "N/A";
  
  // Se for string, converte diretamente (sem new Date())
  if (typeof date === 'string') {
    const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
  }
  
  // Se for objeto Date, extrai sem fuso
  if (date instanceof Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${day}/${month}/${year}`;
  }
  
  return "N/A";
};

// Função para formatar data para o formato YYYY-MM-DD (para inputs date)
const formatDateForInput = (date: string | Date | null | undefined): string => {
  if (!date) return "";
  
  if (typeof date === 'string') {
    const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return `${match[1]}-${match[2]}-${match[3]}`;
    }
    return date;
  }
  
  if (date instanceof Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  
  return "";
};

export default function Meeting() {
  const [, setLocation] = useLocation();
  const [currentWeek, setCurrentWeek] = useState("1");
  const [gotoWeekInput, setGotoWeekInput] = useState("");
  const [selectedArea, setSelectedArea] = useState("all");
  const [selectedDiscipline, setSelectedDiscipline] = useState("all");
  const [selectedTipo, setSelectedTipo] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const [selectedTasksForExclusion, setSelectedTasksForExclusion] = useState<Set<number>>(new Set());
  const [weekSelectedState, setWeekSelectedState] = useState<Map<number, boolean>>(new Map());
  
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showExcludeModal, setShowExcludeModal] = useState(false);
  const [showExcludedListModal, setShowExcludedListModal] = useState(false);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [showBulkExcludeConfirmModal, setShowBulkExcludeConfirmModal] = useState(false);
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [restoreTask, setRestoreTask] = useState<any>(null);
  
  const [selectedWeekForProgress, setSelectedWeekForProgress] = useState<{ startDate: Date; endDate: Date; weekNumber: number } | null>(null);
  
  const [excludeForm, setExcludeForm] = useState({ reason: "" });
  const [holidayForm, setHolidayForm] = useState({ holidayDate: "", name: "", description: "" });
  const [restoreForm, setRestoreForm] = useState({ newStartDate: "", newEndDate: "" });
  const [rescheduleForm, setRescheduleForm] = useState({ newStartDate: "", newEndDate: "", reason: "" });
  const [bulkExcludeReason, setBulkExcludeReason] = useState("");

  const [addTaskTab, setAddTaskTab] = useState("search");
  const [searchExistingTask, setSearchExistingTask] = useState("");
  const [selectedExistingTask, setSelectedExistingTask] = useState<any>(null);
  const [selectedWeekForAdd, setSelectedWeekForAdd] = useState<number>(parseInt(currentWeek));
  const [plannedPercentForAdd, setPlannedPercentForAdd] = useState(100);
  const [newTaskForm, setNewTaskForm] = useState({
    taskCode: "",
    taskName: "",
    discipline: "",
  });

  // Estado para pesquisa no popup de excluídos
  const [searchExcludedTerm, setSearchExcludedTerm] = useState("");

  // Permissões
  const { 
    canEdit, 
    canDelete, 
    canReschedule, 
    canExclude, 
    canAddTask, 
    canAccessExcluded, 
    canExportExcel, 
    canRecordProgress, 
    canComment 
  } = usePermissions();

  // Queries para filtros
  const { data: areas } = trpc.meeting.getAreas.useQuery();
  const { data: disciplines } = trpc.meeting.getDisciplines.useQuery();
  const { data: tipos } = trpc.meeting.getTipos.useQuery();

  const { data: weeklyData, error: weeklyError, isLoading: weeklyLoading, refetch: refetchWeekly } = trpc.meeting.getWeeklyPlanning.useQuery(
    { 
      startWeek: parseInt(currentWeek),
      area: selectedArea === "all" ? undefined : selectedArea,
      discipline: selectedDiscipline === "all" ? undefined : selectedDiscipline,
      tipo: selectedTipo === "all" ? undefined : selectedTipo,
      search: searchTerm === "" ? undefined : searchTerm,
    },
    { retry: false }
  );

  const { data: excludedTasks, refetch: refetchExcluded } = trpc.meeting.getExcludedTasks.useQuery(
    { search: searchExcludedTerm === "" ? undefined : searchExcludedTerm },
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

  const { data: availableTasks, refetch: refetchAvailableTasks } = trpc.meeting.searchAvailableTasks.useQuery(
    { search: searchExistingTask, weekNumber: selectedWeekForAdd },
    { enabled: false }
  );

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
    },
  });

  const excludeTaskMutation = trpc.meeting.excludeTask.useMutation({
    onSuccess: async (data) => {
      toast.success(data.message);
      setShowExcludeModal(false);
      setExcludeForm({ reason: "" });
      setSelectedTask(null);
      await refetchWeekly();
      await refetchExcluded();
    },
    onError: (error: any) => {
      toast.error(`Erro ao excluir: ${error.message}`);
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
      await refetchExcluded();
    },
    onError: (error: any) => {
      toast.error(`Erro ao excluir atividades: ${error.message}`);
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
    },
    onError: (error: any) => {
      toast.error(`Erro ao reprogramar: ${error.message}`);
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

  const createExceptionalTaskMutation = trpc.meeting.createExceptionalTask.useMutation({
    onSuccess: async () => {
      toast.success("Atividade adicionada com sucesso");
      setShowAddTaskModal(false);
      resetAddTaskForm();
      await refetchWeekly();
    },
    onError: (error: any) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  useEffect(() => {
    if (weeklyError && weeklyError.message?.includes("Nenhum projeto")) {
      setLocation("/admin");
    }
  }, [weeklyError, setLocation]);

  // Refetch quando searchTerm mudar
  useEffect(() => {
    refetchWeekly();
  }, [searchTerm]);

  // Refetch quando searchExcludedTerm mudar
  useEffect(() => {
    refetchExcluded();
  }, [searchExcludedTerm]);

  useEffect(() => {
    if (weeklyData?.weeks?.[0]?.tasks?.[0]) {
      const firstTask = weeklyData.weeks[0].tasks[0];
      console.log('[FRONTEND] Dados recebidos:', {
        startDate_raw: firstTask.startDate,
        startDate_type: typeof firstTask.startDate,
        startDate_value: firstTask.startDate,
        finishDate_raw: firstTask.finishDate,
      });
    }
  }, [weeklyData]);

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

  const resetAddTaskForm = () => {
    setAddTaskTab("search");
    setSearchExistingTask("");
    setSelectedExistingTask(null);
    setSelectedWeekForAdd(parseInt(currentWeek));
    setPlannedPercentForAdd(100);
    setNewTaskForm({ taskCode: "", taskName: "", discipline: "" });
  };

  const handleSearchTasks = () => {
    refetchAvailableTasks();
  };

  const handleSelectExistingTask = (task: any) => {
    setSelectedExistingTask(task);
  };

  const handleAddExistingTask = async () => {
    if (!selectedExistingTask) {
      toast.error("Selecione uma atividade");
      return;
    }

    const selectedWeekData = weeks.find(w => w.weekNumber === selectedWeekForAdd);
    if (!selectedWeekData) {
      toast.error("Semana inválida");
      return;
    }

    await createExceptionalTaskMutation.mutateAsync({
      taskCode: selectedExistingTask.taskCode,
      taskName: selectedExistingTask.taskName,
      weekNumber: selectedWeekForAdd,
      weekStartDate: new Date(selectedWeekData.weekStartDate),
      weekEndDate: new Date(selectedWeekData.weekEndDate),
      plannedPercent: plannedPercentForAdd,
    });
  };

  const handleCreateNewTask = async () => {
    if (!newTaskForm.taskCode || !newTaskForm.taskName) {
      toast.error("Preencha o código e nome da atividade");
      return;
    }

    const selectedWeekData = weeks.find(w => w.weekNumber === selectedWeekForAdd);
    if (!selectedWeekData) {
      toast.error("Semana inválida");
      return;
    }

    await createExceptionalTaskMutation.mutateAsync({
      taskCode: newTaskForm.taskCode,
      taskName: newTaskForm.taskName,
      discipline: newTaskForm.discipline || undefined,
      weekNumber: selectedWeekForAdd,
      weekStartDate: new Date(selectedWeekData.weekStartDate),
      weekEndDate: new Date(selectedWeekData.weekEndDate),
      plannedPercent: plannedPercentForAdd,
    });
  };

  const getTaskAlert = (task: any) => {
    const today = new Date();
    // Usar a string de data diretamente para comparar
    const endDateStr = task.finishDate;
    if (!endDateStr) return null;
    
    const [year, month, day] = endDateStr.split('-').map(Number);
    const endDate = new Date(year, month - 1, day);
    
    const blFinishDate = weeklyData?.weeks?.[5]?.weekEndDate;
    
    if (isBefore(endDate, today) && task.physicalCompletePct < 100) {
      return {
        type: "danger",
        message: `Data término (${formatDateSimple(endDate)}) já passou!`,
      };
    }
    
    if (blFinishDate && isAfter(endDate, new Date(blFinishDate))) {
      return {
        type: "warning",
        message: `Término (${formatDateSimple(endDate)}) após BL Project Finish!`,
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
    
    await rescheduleTaskMutation.mutateAsync({
      projectId: 1,
      taskId: selectedTask.id,
      newStartDate: rescheduleForm.newStartDate,
      newEndDate: rescheduleForm.newEndDate,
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

    const commentsMap = new Map<number, string>();
    
    for (const week of weeklyData.weeks) {
      for (const task of week.tasks) {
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
        const comments = commentsMap.get(task.id) || "";
        
        exportData.push({
          "Semana do Contrato": week.weekNumber,
          "Início da Semana": formatDateSimple(week.weekStartDate),
          "Término da Semana": formatDateSimple(week.weekEndDate),
          "Activity ID": task.activityId,
          "Área": task.area || "-",
          "Disciplina": task.discipline || "-",
          "Tipo": task.tipo || "-",
          "Activity Name": task.activityName,
          "Data Início": task.startDate ? formatDateSimple(task.startDate) : "",
          "Data Término": task.finishDate ? formatDateSimple(task.finishDate) : "",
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
    
    const maxWidth = 30;
    worksheet["!cols"] = Object.keys(exportData[0]).map(() => ({ wch: maxWidth }));
    
    XLSX.writeFile(workbook, `programacao_semanal_semana_${currentWeek}.xlsx`);
    toast.success("Excel exportado com sucesso!");
  };

  const weeks = weeklyData?.weeks || [];

  const totalFilteredTasks = weeks.reduce((total, week) => total + week.tasks.length, 0);

  const totalPlannedCost6Weeks = weeklyData?.totalPlannedCost6Weeks || 0;
  const totalActualCost6Weeks = weeklyData?.totalActualCost6Weeks || 0;
  const totalBudgetedPoints6Weeks = weeklyData?.totalBudgetedPoints6Weeks || 0;
  const totalActualPoints6Weeks = weeklyData?.totalActualPoints6Weeks || 0;
  let totalDeviation6Weeks = totalPlannedCost6Weeks > 0 
    ? ((totalActualCost6Weeks - totalPlannedCost6Weeks) / totalPlannedCost6Weeks) * 100 
    : 0;
  // Desvio acumulado não pode ser positivo
  if (totalDeviation6Weeks > 0) {
    totalDeviation6Weeks = 0;
  }

  const weekOptions = Array.from({ length: 52 }, (_, i) => i + 1);

  const hasActiveFilters = selectedArea !== "all" || selectedDiscipline !== "all" || selectedTipo !== "all" || searchTerm !== "";

  const handleClearFilters = () => {
    setSelectedArea("all");
    setSelectedDiscipline("all");
    setSelectedTipo("all");
    setSearchTerm("");
  };

  console.log("[Meeting] Disciplinas do backend:", disciplines);
  console.log("[Meeting] Áreas do backend:", areas);
  console.log("[Meeting] Tipos do backend:", tipos);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">PROGRAMAÇÃO SEMANAL - 6WLA</h1>
            <p className="text-gray-600 mt-1">Gerencie a programação de 6 semanas (Six Weeks Look Ahead)</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {canDelete && selectedTasksForExclusion.size > 0 && (
              <Button variant="destructive" onClick={handleBulkExclude}>
                <Trash className="w-4 h-4 mr-2" />
                Excluir Selecionados ({selectedTasksForExclusion.size})
              </Button>
            )}
            {canAddTask && (
              <Button variant="default" onClick={() => setShowAddTaskModal(true)} className="bg-green-600 hover:bg-green-700">
                <Plus className="w-4 h-4 mr-2" />
                Adicionar Atividade
              </Button>
            )}
            {canExportExcel && (
              <Button variant="outline" onClick={handleDownloadExcel}>
                <Download className="w-4 h-4 mr-2" />
                Exportar Excel
              </Button>
            )}
            {canAccessExcluded && (
              <Button variant="outline" onClick={async () => {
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
            )}
            <Button variant="outline" onClick={() => setShowHolidayModal(true)}>
              <Calendar className="w-4 h-4 mr-2" />
              Feriados
            </Button>
          </div>
        </div>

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
              {areas && areas.length > 0 && (
                <div className="w-48">
                  <Label className="font-medium">Área:</Label>
                  <Select value={selectedArea} onValueChange={setSelectedArea}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Todas as Áreas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as Áreas</SelectItem>
                      {areas.map((area: string) => (
                        <SelectItem key={area} value={area}>{area}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {disciplines && disciplines.length > 0 && (
                <div className="w-64">
                  <Label className="font-medium">Disciplina:</Label>
                  <Select value={selectedDiscipline} onValueChange={setSelectedDiscipline}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Todas as Disciplinas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as Disciplinas</SelectItem>
                      {disciplines.map((discipline: string) => (
                        <SelectItem key={discipline} value={discipline}>
                          {discipline}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {tipos && tipos.length > 0 && (
                <div className="w-48">
                  <Label className="font-medium">Tipo:</Label>
                  <Select value={selectedTipo} onValueChange={setSelectedTipo}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Todos os Tipos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os Tipos</SelectItem>
                      {tipos.map((tipo: string) => (
                        <SelectItem key={tipo} value={tipo}>{tipo}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={handleClearFilters} className="mt-6">
                  Limpar Filtros
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {weeklyLoading ? (
          <Card>
            <CardContent className="py-8 text-center text-gray-500">
              Carregando atividades...
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {weeks.map((week: any) => {
              const sortedTasks = [...week.tasks].sort((a, b) => {
                if (a.area !== b.area) return (a.area || '').localeCompare(b.area || '');
                return (a.discipline || '').localeCompare(b.discipline || '');
              });

              if (sortedTasks.length === 0) return null;

              const weekTaskIds = sortedTasks.map((t: any) => t.id);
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
                          {formatDateSimple(week.weekStartDate)} - {formatDateSimple(week.weekEndDate)}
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
                          <p className="text-xs text-purple-700">ICPROG</p>
                          <p className="text-sm font-bold text-purple-800">{week.icprog?.toFixed(1) || 0}%</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-gray-500">Atividades</p>
                          <p className="text-sm font-bold">{sortedTasks.length}</p>
                        </div>
                        {canDelete && (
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
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <div className="space-y-3">
                      {sortedTasks.map((task: any) => {
                        const alert = getTaskAlert(task);
                        const isSelected = selectedTasksForExclusion.has(task.id);
                        // Estado para alerta de menção não lida
                        const [hasMentionAlert, setHasMentionAlert] = useState(false);
                        
                        return (
                          <div
                            key={task.id}
                            className={`relative border rounded-lg p-4 transition-all ${
                              isSelected ? "bg-blue-50 border-blue-300" :
                              task.actualPercent >= 100 ? "bg-green-50 border-green-300" :
                              alert?.type === "danger" ? "bg-red-50 border-red-300" :
                              alert?.type === "warning" ? "bg-yellow-50 border-yellow-300" :
                              "hover:bg-gray-50"
                            }`}
                          >
                            {/* Alerta visual na barra da atividade quando há menção não lida */}
                            {hasMentionAlert && (
                              <div className="absolute -top-2 -right-2 z-10">
                                <div className="relative">
                                  <BellRing className="w-5 h-5 text-yellow-500 animate-bounce" />
                                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-3 w-3 bg-yellow-500"></span>
                                  </span>
                                </div>
                              </div>
                            )}
                            
                            <div className="flex justify-between items-start flex-wrap gap-4">
                              <div className="flex items-start gap-3 flex-1 min-w-[200px]">
                                {canDelete && (
                                  <Checkbox
                                    checked={isSelected}
                                    onCheckedChange={() => toggleTaskSelection(task.id)}
                                    className="mt-1"
                                  />
                                )}
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-sm bg-gray-100 px-2 py-1 rounded">
                                      {task.activityId}
                                    </span>
                                    <span className="text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full">
                                      {task.area || "-"}
                                    </span>
                                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                                      {task.discipline || "-"}
                                    </span>
                                    <span className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded-full">
                                      {task.tipo || "-"}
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
                                        {task.startDate ? formatDateSimple(task.startDate) : "N/A"} - {task.finishDate ? formatDateSimple(task.finishDate) : "N/A"}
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

                                  <TaskComments 
                                    taskId={task.id} 
                                    taskName={task.activityName} 
                                    canComment={canComment}
                                    onHasUnreadMention={setHasMentionAlert}
                                  />
                                </div>
                              </div>
                              
                              <div className="flex gap-2">
                                {canRecordProgress && (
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
                                )}
                                {canReschedule && (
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
                                )}
                                {canDelete && (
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
                                )}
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

      <Dialog open={showAddTaskModal} onOpenChange={setShowAddTaskModal}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Adicionar Atividade à Programação</DialogTitle>
            <DialogDescription>
              Selecione uma atividade existente ou crie uma nova atividade excepcional
            </DialogDescription>
          </DialogHeader>

          <Tabs value={addTaskTab} onValueChange={setAddTaskTab} className="mt-4">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="search">Buscar Atividade Existente</TabsTrigger>
              <TabsTrigger value="create">Criar Nova Atividade</TabsTrigger>
            </TabsList>

            <TabsContent value="search" className="space-y-4">
              <div className="flex gap-2">
                <div className="flex-1">
                  <Label>Pesquisar</Label>
                  <Input
                    placeholder="Buscar por Activity ID ou Nome..."
                    value={searchExistingTask}
                    onChange={(e) => setSearchExistingTask(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <Button onClick={handleSearchTasks} className="mt-6">
                  <Search className="w-4 h-4 mr-2" />
                  Buscar
                </Button>
              </div>

              {availableTasks && availableTasks.length > 0 && (
                <div className="border rounded-lg overflow-hidden">
                  <div className="max-h-60 overflow-y-auto">
                    {availableTasks.map((task: any) => (
                      <div
                        key={task.id}
                        className={`p-3 border-b cursor-pointer hover:bg-gray-50 transition-colors ${
                          selectedExistingTask?.id === task.id ? "bg-blue-50 border-blue-300" : ""
                        }`}
                        onClick={() => handleSelectExistingTask(task)}
                      >
                        <p className="font-medium">{task.taskCode}</p>
                        <p className="text-sm text-gray-600">{task.taskName}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedExistingTask && (
                <div className="bg-blue-50 p-3 rounded-lg">
                  <p className="text-sm text-blue-800">
                    <strong>Atividade selecionada:</strong> {selectedExistingTask.taskCode} - {selectedExistingTask.taskName}
                  </p>
                </div>
              )}
            </TabsContent>

            <TabsContent value="create" className="space-y-4">
              <div>
                <Label>Activity ID *</Label>
                <Input
                  placeholder="Ex: EXC-000001"
                  value={newTaskForm.taskCode}
                  onChange={(e) => setNewTaskForm({ ...newTaskForm, taskCode: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Nome da Atividade *</Label>
                <Input
                  placeholder="Digite o nome da atividade"
                  value={newTaskForm.taskName}
                  onChange={(e) => setNewTaskForm({ ...newTaskForm, taskName: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Disciplina (opcional)</Label>
                <Select value={newTaskForm.discipline || "none"} onValueChange={(value) => setNewTaskForm({ ...newTaskForm, discipline: value === "none" ? "" : value })}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Selecione uma disciplina" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhuma</SelectItem>
                    {disciplines?.map((discipline: string) => (
                      <SelectItem key={discipline} value={discipline}>
                        {discipline}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </TabsContent>

            <div className="border-t pt-4 mt-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Semana do Contrato *</Label>
                  <Select value={selectedWeekForAdd.toString()} onValueChange={(value) => setSelectedWeekForAdd(parseInt(value))}>
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {weekOptions.map((week) => (
                        <SelectItem key={week} value={week.toString()}>
                          Semana {week}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Percentual Planejado para a Semana (%)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="5"
                    value={plannedPercentForAdd}
                    onChange={(e) => setPlannedPercentForAdd(parseFloat(e.target.value) || 0)}
                    className="mt-1"
                  />
                  <p className="text-xs text-gray-500 mt-1">Percentual do avanço esperado para esta semana</p>
                </div>
              </div>
            </div>
          </Tabs>

          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => setShowAddTaskModal(false)}>
              Cancelar
            </Button>
            <Button
              onClick={addTaskTab === "search" ? handleAddExistingTask : handleCreateNewTask}
              disabled={createExceptionalTaskMutation.isPending}
              className="bg-green-600 hover:bg-green-700"
            >
              {createExceptionalTaskMutation.isPending ? "Adicionando..." : "Adicionar à Programação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
                <strong>Período atual:</strong> {selectedTask?.startDate ? formatDateSimple(selectedTask.startDate) : "N/A"} - {selectedTask?.finishDate ? formatDateSimple(selectedTask.finishDate) : "N/A"}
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

      <Dialog open={showExcludedListModal} onOpenChange={setShowExcludedListModal}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Atividades Excluídas da Programação</DialogTitle>
            <DialogDescription>
              Atividades que foram removidas da programação semanal
            </DialogDescription>
          </DialogHeader>
          
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              type="text"
              placeholder="Buscar por Activity ID ou Nome da atividade excluída..."
              value={searchExcludedTerm}
              onChange={(e) => setSearchExcludedTerm(e.target.value)}
              className="pl-9"
            />
          </div>
          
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
                          newStartDate: excluded.originalStartDate ? formatDateForInput(excluded.originalStartDate) : "",
                          newEndDate: excluded.originalEndDate ? formatDateForInput(excluded.originalEndDate) : "",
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
              <p className="text-center text-gray-500 py-8">
                {searchExcludedTerm ? "Nenhuma atividade encontrada com este termo." : "Nenhuma atividade excluída"}
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>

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
                    <span>{formatDateSimple(holiday.holidayDate)} - {holiday.name}</span>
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