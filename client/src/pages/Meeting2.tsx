import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertCircle, Plus, Edit2, Trash2, Download, ChevronLeft, ChevronRight, Calendar, X, RotateCcw, Ban, AlertTriangle, Search } from "lucide-react";
import { format, differenceInDays, isBefore, isAfter } from "date-fns";
import { toast } from "sonner";
import * as XLSX from "xlsx";

export default function Meeting() {
  const [, setLocation] = useLocation();
  const [currentWeek, setCurrentWeek] = useState("1");
  const [selectedDiscipline, setSelectedDiscipline] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTask, setSelectedTask] = useState<any>(null);
  
  // Estados para modais
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showExcludeModal, setShowExcludeModal] = useState(false);
  const [showExcludedListModal, setShowExcludedListModal] = useState(false);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [restoreTask, setRestoreTask] = useState<any>(null);
  
  // Estados para formulários
  const [progressForm, setProgressForm] = useState({
    actualPercent: "",
    notes: "",
  });
  
  const [excludeForm, setExcludeForm] = useState({
    reason: "",
  });
  
  const [holidayForm, setHolidayForm] = useState({
    holidayDate: "",
    name: "",
    description: "",
  });
  
  const [restoreForm, setRestoreForm] = useState({
    newStartDate: "",
    newEndDate: "",
  });

  // Queries
  const { data: weeklyData, error: weeklyError, isLoading: weeklyLoading, refetch: refetchWeekly } = trpc.meeting.getWeeklyPlanning.useQuery(
    { startWeek: parseInt(currentWeek) },
    { retry: false }
  );

  const { data: excludedTasks, refetch: refetchExcluded } = trpc.meeting.getExcludedTasks.useQuery({});
  const { data: holidays, refetch: refetchHolidays } = trpc.meeting.getHolidays.useQuery({});
  const { data: reschedulingHistory, refetch: refetchHistory } = trpc.meeting.getReschedulingHistory.useQuery({});

  // Mutations
  const recordProgressMutation = trpc.meeting.recordDailyProgress.useMutation({
    onSuccess: () => {
      toast.success("Avanço registrado com sucesso");
      setShowProgressModal(false);
      setProgressForm({ actualPercent: "", notes: "" });
      refetchWeekly();
    },
    onError: (error: any) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  const excludeTaskMutation = trpc.meeting.excludeTask.useMutation({
    onSuccess: () => {
      toast.success("Atividade excluída da programação");
      setShowExcludeModal(false);
      setExcludeForm({ reason: "" });
      refetchWeekly();
      refetchExcluded();
    },
    onError: (error: any) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  const restoreTaskMutation = trpc.meeting.restoreTask.useMutation({
    onSuccess: () => {
      toast.success("Atividade reprogramada com sucesso");
      setShowRestoreModal(false);
      setRestoreForm({ newStartDate: "", newEndDate: "" });
      refetchWeekly();
      refetchExcluded();
    },
    onError: (error: any) => {
      toast.error(`Erro: ${error.message}`);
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

  // CORREÇÃO: Extrair disciplina corretamente do Activity ID
  // Exemplo: "OCERJ-I-000552000" -> "I"
  const extractDiscipline = (activityId: string): string => {
    if (!activityId) return "";
    const parts = activityId.split("-");
    if (parts.length >= 2) {
      // Pega a segunda parte (ex: "I", "C", "M", "O")
      return parts[1].toUpperCase();
    }
    // Fallback: pegar a primeira letra após o prefixo
    const match = activityId.match(/^[A-Z]+-([A-Z])-/i);
    if (match) return match[1].toUpperCase();
    return activityId.charAt(0).toUpperCase();
  };

  // Verificar se a atividade é válida (não é Z, P, S)
  const isValidDiscipline = (discipline: string): boolean => {
    const invalidDisciplines = ["Z", "P", "S"];
    return !invalidDisciplines.includes(discipline);
  };

  // Verificar alertas de atividades
  const getTaskAlert = (task: any) => {
    const today = new Date();
    const endDate = new Date(task.finishDate);
    const startDate = new Date(task.startDate);
    const blFinishDate = weeklyData?.weeks?.[0]?.weekEndDate;
    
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

  // Registrar avanço
  const handleRecordProgress = async () => {
    if (!selectedTask || !selectedDate) {
      toast.error("Selecione uma tarefa e data");
      return;
    }

    if (!progressForm.actualPercent) {
      toast.error("Informe o percentual realizado");
      return;
    }

    await recordProgressMutation.mutateAsync({
      projectId: 1,
      taskId: selectedTask.id,
      progressDate: new Date(selectedDate),
      actualPercent: parseFloat(progressForm.actualPercent),
      notes: progressForm.notes,
    });
  };

  // Excluir atividade
  const handleExcludeTask = async () => {
    if (!selectedTask) return;
    
    await excludeTaskMutation.mutateAsync({
      projectId: 1,
      taskId: selectedTask.id,
      reason: excludeForm.reason,
    });
  };

  // Reprogramar atividade
  const handleRestoreTask = async () => {
    if (!restoreTask) return;
    
    await restoreTaskMutation.mutateAsync({
      projectId: 1,
      taskId: restoreTask.taskId,
      newStartDate: restoreForm.newStartDate ? new Date(restoreForm.newStartDate) : undefined,
      newEndDate: restoreForm.newEndDate ? new Date(restoreForm.newEndDate) : undefined,
    });
  };

  // Adicionar feriado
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

  // Download Excel das atividades da semana
  const handleDownloadExcel = () => {
    if (!weeklyData?.weeks) {
      toast.error("Nenhum dado para exportar");
      return;
    }

    const exportData: any[] = [];
    
    for (const week of weeklyData.weeks) {
      for (const task of week.tasks) {
        const discipline = extractDiscipline(task.activityId);
        if (!isValidDiscipline(discipline)) continue;
        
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
          "Desvio (%)": task.deviation?.toFixed(2) || "0",
          "Status": task.status || "planned",
          "Alerta": getTaskAlert(task)?.message || "",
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
    const maxWidth = 20;
    worksheet["!cols"] = Object.keys(exportData[0]).map(() => ({ wch: maxWidth }));
    
    XLSX.writeFile(workbook, `programacao_semanal_semana_${currentWeek}.xlsx`);
    toast.success("Excel exportado com sucesso!");
  };

  // Mapeamento de disciplinas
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

  // Coletar disciplinas disponíveis dos dados (apenas válidas)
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

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Programação Semanal</h1>
            <p className="text-gray-600">Gerencie a programação de 6 semanas e avanços físicos</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleDownloadExcel}>
              <Download className="w-4 h-4 mr-2" />
              Exportar Excel
            </Button>
            <Button variant="outline" onClick={() => setShowExcludedListModal(true)}>
              <Ban className="w-4 h-4 mr-2" />
              Atividades Excluídas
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
            <div className="flex items-center justify-between">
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
                {weeklyData?.weeks?.[0] && (
                  <p className="text-sm text-gray-500">
                    Período: {format(new Date(weeklyData.weeks[0].weekStartDate), "dd/MM/yyyy")} - {format(new Date(weeklyData.weeks[5]?.weekEndDate || weeklyData.weeks[0].weekEndDate), "dd/MM/yyyy")}
                  </p>
                )}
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
          </CardContent>
        </Card>

        {/* Filtros: Disciplina e Pesquisa */}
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
              // Filtrar atividades por disciplina, pesquisa e validade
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

              return (
                <Card key={week.weekNumber}>
                  <CardHeader className="bg-blue-50 rounded-t-lg">
                    <CardTitle className="text-blue-900">
                      Semana {week.weekNumber} do Contrato
                    </CardTitle>
                    <CardDescription>
                      {format(new Date(week.weekStartDate), "dd/MM/yyyy")} - {format(new Date(week.weekEndDate), "dd/MM/yyyy")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <div className="space-y-3">
                      {filteredTasks.map((task: any) => {
                        const alert = getTaskAlert(task);
                        const discipline = extractDiscipline(task.activityId);
                        return (
                          <div
                            key={task.id}
                            className={`border rounded-lg p-4 transition-all ${
                              alert?.type === "danger" ? "bg-red-50 border-red-300" :
                              alert?.type === "warning" ? "bg-yellow-50 border-yellow-300" :
                              "hover:bg-gray-50"
                            }`}
                          >
                            <div className="flex justify-between items-start">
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
                                <div className="mt-2 grid grid-cols-4 gap-4 text-sm">
                                  <div>
                                    <span className="text-gray-500">Período:</span>
                                    <span className="ml-2">
                                      {task.startDate ? format(new Date(task.startDate), "dd/MM/yyyy") : "N/A"} - {task.finishDate ? format(new Date(task.finishDate), "dd/MM/yyyy") : "N/A"}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-gray-500">Programado esta semana:</span>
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
                                      style={{ width: `${task.plannedPercent || 0}%` }}
                                    />
                                    <div
                                      className="bg-green-600 h-2 rounded-full absolute left-0 top-0 opacity-70"
                                      style={{ width: `${task.actualPercent || 0}%` }}
                                    />
                                  </div>
                                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                                    <span>Programado: {task.plannedPercent?.toFixed(1) || 0}%</span>
                                    <span>Realizado: {task.actualPercent?.toFixed(1) || 0}%</span>
                                    <span>Desvio: {(task.deviation || 0).toFixed(1)}%</span>
                                  </div>
                                </div>
                              </div>
                              
                              <div className="flex gap-2 ml-4">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedTask(task);
                                    setShowProgressModal(true);
                                  }}
                                >
                                  <Edit2 className="w-4 h-4 mr-1" />
                                  Avanço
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

      {/* Modal: Registrar Avanço */}
      <Dialog open={showProgressModal} onOpenChange={setShowProgressModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Avanço Físico</DialogTitle>
            <DialogDescription>
              {selectedTask?.activityId} - {selectedTask?.activityName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Data do Avanço</Label>
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>
            <div>
              <Label>Percentual Realizado (%)</Label>
              <Input
                type="number"
                step="0.1"
                min="0"
                max="100"
                placeholder="Ex: 25.5"
                value={progressForm.actualPercent}
                onChange={(e) => setProgressForm({ ...progressForm, actualPercent: e.target.value })}
              />
              <p className="text-xs text-gray-500 mt-1">
                Programado para esta semana: {selectedTask?.plannedPercent?.toFixed(2) || 0}%
              </p>
            </div>
            <div>
              <Label>Observações</Label>
              <Textarea
                placeholder="Adicione observações..."
                value={progressForm.notes}
                onChange={(e) => setProgressForm({ ...progressForm, notes: e.target.value })}
              />
            </div>
            <Button onClick={handleRecordProgress} disabled={recordProgressMutation.isPending} className="w-full">
              {recordProgressMutation.isPending ? "Salvando..." : "Salvar Avanço"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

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
                  <div className="flex justify-between items-start">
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

      {/* Modal: Reprogramar Atividade */}
      <Dialog open={showRestoreModal} onOpenChange={setShowRestoreModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reprogramar Atividade</DialogTitle>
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
          
          {/* Lista de feriados existentes */}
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
                  placeholder="Data do feriado"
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