import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle, Plus, Edit2, AlertTriangle, TrendingDown } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

interface DeviationAlert {
  taskId: number;
  taskName: string;
  type: "schedule" | "cost" | "performance";
  severity: "low" | "medium" | "high";
  deviation: number;
  message: string;
}

export default function MeetingAdvanced() {
  const [, setLocation] = useLocation();
  const [startWeek, setStartWeek] = useState(1);
  const [selectedWbs, setSelectedWbs] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  
  // Estados para modais
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  
  // Estados para formulários
  const [progressForm, setProgressForm] = useState({
    actualQuantity: "",
    notes: "",
  });
  
  const [rescheduleForm, setRescheduleForm] = useState({
    newStartDate: "",
    newEndDate: "",
    reason: "",
    notes: "",
  });

  // Estados para alertas
  const [deviationAlerts, setDeviationAlerts] = useState<DeviationAlert[]>([]);
  const [showAlerts, setShowAlerts] = useState(true);

  // Obter programação semanal
  const { data: weeklyPlanning, error: weeklyError, isLoading: weeklyLoading } = trpc.meeting.getWeeklyPlanning.useQuery(
    {
      startWeek,
    },
    {
      retry: false,
    }
  );

  // Redirecionar para /admin se não houver projeto
  useEffect(() => {
    if (weeklyError && weeklyError.message?.includes("Nenhum projeto")) {
      setLocation("/admin");
    }
  }, [weeklyError, setLocation]);

  // Obter avanço da semana -1
  const { data: weekMinusOne } = trpc.meeting.getWeekMinusOneProgress.useQuery({});

  // Obter histórico de replanejamentos
  const { data: reschedulingHistory } = trpc.meeting.getReschedulingHistory.useQuery({});

  // Simular cálculo de alertas de desvios
  useEffect(() => {
    if (weeklyPlanning && weeklyPlanning.length > 0) {
      const alerts: DeviationAlert[] = [];
      
      weeklyPlanning.forEach((week) => {
        week.tasks.forEach((task) => {
          const completion = task.physicalCompletePct || 0;
          const expectedCompletion = (week.weekNumber / 26) * 100; // Assumindo 26 semanas total
          
          if (completion < expectedCompletion - 10) {
            alerts.push({
              taskId: task.id,
              taskName: task.taskName,
              type: "performance",
              severity: completion < expectedCompletion - 20 ? "high" : "medium",
              deviation: expectedCompletion - completion,
              message: `Atraso de ${(expectedCompletion - completion).toFixed(1)}% em relação ao planejado`,
            });
          }
        });
      });
      
      setDeviationAlerts(alerts);
    }
  }, [weeklyPlanning]);

  // Mutations
  const recordProgressMutation = trpc.meeting.recordDailyProgress.useMutation({
    onSuccess: () => {
      toast.success("Avanço registrado com sucesso");
      setShowProgressModal(false);
      setProgressForm({ actualQuantity: "", notes: "" });
    },
    onError: (error) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  const rescheduleMutation = trpc.meeting.rescheduleTask.useMutation({
    onSuccess: () => {
      toast.success("Atividade replanejada com sucesso");
      setShowRescheduleModal(false);
      setRescheduleForm({ newStartDate: "", newEndDate: "", reason: "", notes: "" });
    },
    onError: (error) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  // Handlers
  const handleRecordProgress = async () => {
    if (!selectedTask || !selectedDate) {
      toast.error("Selecione uma tarefa e data");
      return;
    }

    if (!progressForm.actualQuantity) {
      toast.error("Informe a quantidade realizada");
      return;
    }

    await recordProgressMutation.mutateAsync({
      projectId: 1,
      taskId: selectedTask.id,
      progressDate: selectedDate,
      actualQuantity: progressForm.actualQuantity,
      notes: progressForm.notes,
    });
  };

  const handleReschedule = async () => {
    if (!selectedTask) {
      toast.error("Selecione uma tarefa");
      return;
    }

    if (!rescheduleForm.newStartDate || !rescheduleForm.newEndDate) {
      toast.error("Informe as novas datas");
      return;
    }

    if (!rescheduleForm.reason) {
      toast.error("Informe o motivo do replanejamento");
      return;
    }

    await rescheduleMutation.mutateAsync({
      projectId: 1,
      taskId: selectedTask.id,
      newStartDate: new Date(rescheduleForm.newStartDate),
      newEndDate: new Date(rescheduleForm.newEndDate),
      reason: rescheduleForm.reason,
      notes: rescheduleForm.notes,
    });
  };

  // Filtrar tarefas
  const filteredWeeklyPlanning = weeklyPlanning?.map((week) => ({
    ...week,
    tasks: week.tasks.filter((task) => {
      if (selectedStatus && task.statusCode !== selectedStatus) return false;
      return true;
    }),
  }));

  // Mostrar erro se houver
  if (weeklyError && !weeklyError.message?.includes("Nenhum projeto")) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-lg text-red-600">Erro ao carregar dados. Redirecionando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold">Reunião de Programação</h1>
            <p className="text-muted-foreground mt-2">
              Lookahead 6 semanas com filtros avançados e alertas de desvios
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant={showAlerts ? "default" : "outline"}
              size="sm"
              onClick={() => setShowAlerts(!showAlerts)}
            >
              <AlertTriangle className="w-4 h-4 mr-2" />
              {deviationAlerts.length} Alertas
            </Button>
          </div>
        </div>

        {/* Alertas de Desvios */}
        {showAlerts && deviationAlerts.length > 0 && (
          <div className="space-y-2">
            {deviationAlerts.map((alert, idx) => (
              <Alert
                key={idx}
                className={
                  alert.severity === "high"
                    ? "border-red-500 bg-red-50"
                    : alert.severity === "medium"
                    ? "border-yellow-500 bg-yellow-50"
                    : "border-blue-500 bg-blue-50"
                }
              >
                <AlertTriangle
                  className={`h-4 w-4 ${
                    alert.severity === "high"
                      ? "text-red-600"
                      : alert.severity === "medium"
                      ? "text-yellow-600"
                      : "text-blue-600"
                  }`}
                />
                <AlertTitle className="ml-2">
                  {alert.taskName} ({alert.type})
                </AlertTitle>
                <AlertDescription className="ml-2">
                  {alert.message}
                </AlertDescription>
              </Alert>
            ))}
          </div>
        )}

        {/* Filtros */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Filtros</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="status-filter">Status</Label>
                <Select value={selectedStatus || ""} onValueChange={(v) => setSelectedStatus(v || null)}>
                  <SelectTrigger id="status-filter">
                    <SelectValue placeholder="Todos os status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Todos</SelectItem>
                    <SelectItem value="Planejada">Planejada</SelectItem>
                    <SelectItem value="Em Progresso">Em Progresso</SelectItem>
                    <SelectItem value="Concluída">Concluída</SelectItem>
                    <SelectItem value="Atrasada">Atrasada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStartWeek(Math.max(1, startWeek - 6))}
                >
                  ← Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStartWeek(startWeek + 6)}
                >
                  Próximo →
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="lookahead" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="lookahead">Lookahead 6 Semanas</TabsTrigger>
            <TabsTrigger value="progress">Avanço Semanal</TabsTrigger>
            <TabsTrigger value="history">Replanejamentos</TabsTrigger>
          </TabsList>

          {/* Lookahead Tab */}
          <TabsContent value="lookahead" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Programação Semanal</CardTitle>
                <CardDescription>
                  Distribuição de atividades para as próximas 6 semanas
                </CardDescription>
              </CardHeader>
              <CardContent>
                {weeklyLoading ? (
                  <div className="flex items-center justify-center h-64">
                    <p className="text-muted-foreground">Carregando...</p>
                  </div>
                ) : filteredWeeklyPlanning && filteredWeeklyPlanning.length > 0 ? (
                  <div className="space-y-4">
                    {filteredWeeklyPlanning.map((week) => (
                      <Card key={week.weekNumber} className="bg-muted/50">
                        <CardHeader className="pb-3">
                          <div className="flex justify-between items-center">
                            <div>
                              <CardTitle className="text-base">
                                Semana {week.weekNumber}
                              </CardTitle>
                              <CardDescription>
                                {format(new Date(week.weekStartDate), "dd/MM/yyyy")} a{" "}
                                {format(new Date(week.weekEndDate), "dd/MM/yyyy")}
                              </CardDescription>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent>
                          {week.tasks.length > 0 ? (
                            <div className="space-y-2">
                              {week.tasks.map((task) => {
                                const hasAlert = deviationAlerts.some((a) => a.taskId === task.id);
                                return (
                                  <div
                                    key={task.id}
                                    className={`flex items-center justify-between p-3 bg-background rounded border transition-colors ${
                                      hasAlert
                                        ? "border-red-500 bg-red-50"
                                        : "hover:border-primary/50"
                                    }`}
                                  >
                                    <div className="flex-1">
                                      <p className="font-medium text-sm">{task.taskName}</p>
                                      <p className="text-xs text-muted-foreground">
                                        ID: {task.taskId}
                                      </p>
                                    </div>
                                    <div className="text-right mr-4">
                                      <div className="flex items-center gap-2">
                                        <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                                          <div
                                            className="h-full bg-green-500"
                                            style={{
                                              width: `${task.physicalCompletePct || 0}%`,
                                            }}
                                          />
                                        </div>
                                        <p className="text-sm font-semibold w-12">
                                          {task.physicalCompletePct || 0}%
                                        </p>
                                      </div>
                                      <p className="text-xs text-muted-foreground">
                                        {task.statusCode || "Planejada"}
                                      </p>
                                    </div>
                                    <div className="flex gap-1">
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          setSelectedTask(task);
                                          setShowRescheduleModal(true);
                                        }}
                                      >
                                        <Edit2 className="w-3 h-3" />
                                      </Button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              Nenhuma atividade programada
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-64 text-muted-foreground">
                    <AlertCircle className="w-5 h-5 mr-2" />
                    Sem dados disponíveis
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Progress Tab */}
          <TabsContent value="progress" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Avanço da Semana -1</CardTitle>
                <CardDescription>
                  Registro diário de realizado vs programado
                </CardDescription>
              </CardHeader>
              <CardContent>
                {weekMinusOne ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-7 gap-2">
                      {Object.entries(weekMinusOne.progressByDay).map(
                        ([dateStr, dayData]: any) => (
                          <Card key={dateStr} className="p-3">
                            <p className="text-xs font-semibold text-center mb-2">
                              {dayData.dayName}
                            </p>
                            <p className="text-xs text-center text-muted-foreground mb-3">
                              {format(new Date(dayData.date), "dd/MM")}
                            </p>
                            {dayData.progress.length > 0 ? (
                              <div className="space-y-1">
                                {dayData.progress.map((p: any, idx: number) => (
                                  <div key={idx} className="text-xs">
                                    <p className="font-medium">{p.actualQuantity}</p>
                                    {p.notes && (
                                      <p className="text-muted-foreground text-xs">
                                        {p.notes}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="w-full"
                                onClick={() => {
                                  setSelectedDate(new Date(dateStr));
                                  setShowProgressModal(true);
                                }}
                              >
                                <Plus className="w-3 h-3" />
                              </Button>
                            )}
                          </Card>
                        )
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-64 text-muted-foreground">
                    <AlertCircle className="w-5 h-5 mr-2" />
                    Sem dados disponíveis
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* History Tab */}
          <TabsContent value="history" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Histórico de Replanejamentos</CardTitle>
                <CardDescription>
                  Registro de todas as alterações de programação
                </CardDescription>
              </CardHeader>
              <CardContent>
                {reschedulingHistory && reschedulingHistory.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-2 px-2">Task ID</th>
                          <th className="text-left py-2 px-2">Data Original</th>
                          <th className="text-left py-2 px-2">Nova Data</th>
                          <th className="text-left py-2 px-2">Motivo</th>
                          <th className="text-left py-2 px-2">Replanejado Por</th>
                          <th className="text-left py-2 px-2">Data</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reschedulingHistory.map((item) => (
                          <tr key={item.id} className="border-b hover:bg-muted/50">
                            <td className="py-2 px-2">{item.taskId}</td>
                            <td className="py-2 px-2">
                              {format(new Date(item.originalWeekStartDate), "dd/MM/yyyy")}
                            </td>
                            <td className="py-2 px-2">
                              {format(new Date(item.newWeekStartDate), "dd/MM/yyyy")}
                            </td>
                            <td className="py-2 px-2">{item.reason}</td>
                            <td className="py-2 px-2">{item.rescheduledBy || "-"}</td>
                            <td className="py-2 px-2">
                              {format(new Date(item.createdAt), "dd/MM/yyyy HH:mm")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-64 text-muted-foreground">
                    <AlertCircle className="w-5 h-5 mr-2" />
                    Sem replanejamentos registrados
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Modal de Registro de Avanço */}
      <Dialog open={showProgressModal} onOpenChange={setShowProgressModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Avanço Diário</DialogTitle>
            <DialogDescription>
              {selectedDate && format(new Date(selectedDate), "dd/MM/yyyy")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="quantity">Quantidade Realizada</Label>
              <Input
                id="quantity"
                type="number"
                placeholder="Ex: 100"
                value={progressForm.actualQuantity}
                onChange={(e) =>
                  setProgressForm({ ...progressForm, actualQuantity: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="notes">Observações</Label>
              <Textarea
                id="notes"
                placeholder="Notas sobre o avanço"
                value={progressForm.notes}
                onChange={(e) =>
                  setProgressForm({ ...progressForm, notes: e.target.value })
                }
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowProgressModal(false)}>
                Cancelar
              </Button>
              <Button onClick={handleRecordProgress} disabled={recordProgressMutation.isPending}>
                {recordProgressMutation.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de Replanejamento */}
      <Dialog open={showRescheduleModal} onOpenChange={setShowRescheduleModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replaneja Atividade</DialogTitle>
            <DialogDescription>
              {selectedTask?.taskName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="newStartDate">Nova Data de Início</Label>
              <Input
                id="newStartDate"
                type="date"
                value={rescheduleForm.newStartDate}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, newStartDate: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="newEndDate">Nova Data de Fim</Label>
              <Input
                id="newEndDate"
                type="date"
                value={rescheduleForm.newEndDate}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, newEndDate: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="reason">Motivo do Replanejamento</Label>
              <Textarea
                id="reason"
                placeholder="Explique o motivo da alteração"
                value={rescheduleForm.reason}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, reason: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="rescheduleNotes">Observações</Label>
              <Textarea
                id="rescheduleNotes"
                placeholder="Notas adicionais"
                value={rescheduleForm.notes}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, notes: e.target.value })
                }
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowRescheduleModal(false)}>
                Cancelar
              </Button>
              <Button onClick={handleReschedule} disabled={rescheduleMutation.isPending}>
                {rescheduleMutation.isPending ? "Salvando..." : "Replaneja"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
