import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertCircle, Upload, CheckCircle, FileSpreadsheet, Plus, Trash2, AlertTriangle } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function Admin() {
  const [, setLocation] = useLocation();
  const [formData, setFormData] = useState({
    contractSignatureDate: "",
    totalContractValue: "",
    totalPlannedPoints: "",
  });

  const [projectForm, setProjectForm] = useState({
    projectName: "",
    projectId: "",
    planStartDate: "",
    planEndDate: "",
  });

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedEAPFile, setSelectedEAPFile] = useState<File | null>(null);
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const utils = trpc.useUtils();

  // Obter configuração atual
  const { data: config, isLoading: configLoading } = trpc.contract.getConfig.useQuery();

  // Obter histórico de importações
  const { data: importHistory } = trpc.contract.listImports.useQuery();

  // Verificar status dos dados
  const { data: dataStatus, refetch: refetchDataStatus } = trpc.admin.checkDataStatus.useQuery();

  // Mutation para salvar configuração
  const saveConfig = trpc.contract.updateConfig.useMutation({
    onSuccess: () => {
      toast.success("Configuração salva com sucesso");
      utils.contract.getConfig.invalidate();
      refetchDataStatus();
    },
    onError: (error: any) => {
      toast.error("Erro ao salvar configuração: " + error.message);
    },
  });

  // Mutation para criar projeto
  const createProject = trpc.contract.createProject.useMutation({
    onSuccess: () => {
      toast.success("Projeto criado com sucesso");
      setProjectForm({
        projectName: "",
        projectId: "",
        planStartDate: "",
        planEndDate: "",
      });
      utils.contract.listImports.invalidate();
      utils.contract.getConfig.invalidate();
      refetchDataStatus();
    },
    onError: (error: any) => {
      toast.error("Erro ao criar projeto: " + error.message);
    },
  });

  // Mutation para importar Excel (Primavera)
  const importExcel = trpc.reindex.importReindexData.useMutation({
    onSuccess: () => {
      toast.success("Planilha importada com sucesso");
      setSelectedFile(null);
      utils.contract.getConfig.invalidate();
      utils.contract.listImports.invalidate();
      utils.measurement.getMeasurementData.invalidate();
      refetchDataStatus();
    },
    onError: (error: any) => {
      toast.error("Erro ao importar planilha: " + error.message);
    },
  });

  // Mutation para importar EAP
  const importEAP = trpc.reindex.importEAPData.useMutation({
    onSuccess: () => {
      toast.success("Planilha EAP importada com sucesso");
      setSelectedEAPFile(null);
      utils.measurement.getMeasurementData.invalidate();
      refetchDataStatus();
    },
    onError: (error: any) => {
      toast.error("Erro ao importar planilha EAP: " + error.message);
    },
  });

  // Mutation para resetar dados
  const resetDataMutation = trpc.admin.resetProjectData.useMutation({
    onSuccess: (data) => {
      toast.success(data.message);
      setShowResetDialog(false);
      setResetConfirmText("");
      utils.contract.getConfig.invalidate();
      utils.contract.listImports.invalidate();
      utils.meeting.getWeeklyPlanning.invalidate();
      utils.dashboard.getSCurveData.invalidate();
      utils.dashboard.getExecutiveSummary.invalidate();
      utils.dashboard.getRundown.invalidate();
      utils.measurement.getMeasurementData.invalidate();
      refetchDataStatus();
    },
    onError: (error: any) => {
      toast.error("Erro ao resetar dados: " + error.message);
    },
  });

  // Carregar configuração quando disponível
  useEffect(() => {
    console.log("[Admin] Config recebido:", config);
    if (config) {
      let signatureDate = "";
      if (config.contract_signature_date) {
        const date = new Date(config.contract_signature_date);
        if (!isNaN(date.getTime())) {
          signatureDate = date.toISOString().split("T")[0];
        }
      }
      
      setFormData({
        contractSignatureDate: signatureDate,
        totalContractValue: config.total_contract_value?.toString() || "",
        totalPlannedPoints: config.total_scheduled_points?.toString() || "",
      });
      console.log("[Admin] FormData atualizado:", {
        contractSignatureDate: signatureDate,
        totalContractValue: config.total_contract_value,
        totalPlannedPoints: config.total_scheduled_points,
      });
    }
  }, [config]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleProjectInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setProjectForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (
      !formData.contractSignatureDate ||
      !formData.totalContractValue ||
      !formData.totalPlannedPoints
    ) {
      toast.error("Todos os campos são obrigatórios");
      return;
    }

    const date = new Date(formData.contractSignatureDate + "T00:00:00");
    if (isNaN(date.getTime())) {
      toast.error("Data inválida");
      return;
    }

    console.log("[Admin] Salvando configuração:", {
      contractSignatureDate: date,
      totalContractValue: formData.totalContractValue,
      totalScheduledPoints: formData.totalPlannedPoints,
    });

    saveConfig.mutate({
      contractSignatureDate: date,
      totalContractValue: formData.totalContractValue,
      totalScheduledPoints: formData.totalPlannedPoints,
    });
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();

    if (
      !projectForm.projectName ||
      !projectForm.projectId ||
      !projectForm.planStartDate ||
      !projectForm.planEndDate
    ) {
      toast.error("Todos os campos do projeto são obrigatórios");
      return;
    }

    const startDate = new Date(projectForm.planStartDate + "T00:00:00");
    const endDate = new Date(projectForm.planEndDate + "T00:00:00");

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      toast.error("Datas inválidas");
      return;
    }

    if (startDate >= endDate) {
      toast.error("Data de início deve ser anterior à data de fim");
      return;
    }

    createProject.mutate({
      projectName: projectForm.projectName,
      projectId: projectForm.projectId,
      planStartDate: startDate,
      planEndDate: endDate,
    });
  };

  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFile) {
      toast.error("Selecione um arquivo Excel");
      return;
    }

    try {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        const base64String = result.split(",")[1] || result;
        
        importExcel.mutate({
          filePath: selectedFile.name,
          fileName: selectedFile.name,
          fileContent: base64String,
          notes: `Importação da semana de ${format(new Date(), "dd/MM/yyyy")}`,
        });
      };
      reader.readAsDataURL(selectedFile);
    } catch (error) {
      toast.error("Erro ao ler arquivo: " + (error as Error).message);
    }
  };

  const handleEAPUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedEAPFile) {
      toast.error("Selecione um arquivo Excel EAP");
      return;
    }

    try {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        const base64String = result.split(",")[1] || result;
        
        importEAP.mutate({
          filePath: selectedEAPFile.name,
          fileName: selectedEAPFile.name,
          fileContent: base64String,
          notes: `Importação EAP de ${format(new Date(), "dd/MM/yyyy")}`,
        });
      };
      reader.readAsDataURL(selectedEAPFile);
    } catch (error) {
      toast.error("Erro ao ler arquivo: " + (error as Error).message);
    }
  };

  const handleResetData = () => {
    if (resetConfirmText !== "RESETAR") {
      toast.error('Digite "RESETAR" para confirmar');
      return;
    }
    resetDataMutation.mutate({ confirmReset: true });
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Administração</h1>
            <p className="text-muted-foreground mt-2">
              Configure o contrato, importe dados e gerencie o projeto
            </p>
          </div>
          {dataStatus?.hasData && (
            <Button
              variant="destructive"
              onClick={() => setShowResetDialog(true)}
              className="gap-2"
            >
              <Trash2 className="w-4 h-4" />
              Resetar Dados
            </Button>
          )}
        </div>

        {/* Status dos Dados */}
        {dataStatus && (
          <Card className="bg-blue-50 border-blue-200">
            <CardContent className="pt-6">
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-sm text-blue-800 font-medium">Status dos Dados</p>
                  {dataStatus.hasData ? (
                    <p className="text-xs text-blue-600 mt-1">
                      {dataStatus.counts?.tasks || 0} atividades carregadas | 
                      {dataStatus.counts?.weekly || 0} semanas programadas
                    </p>
                  ) : (
                    <p className="text-xs text-blue-600 mt-1">Nenhum dado carregado. Importe uma planilha para começar.</p>
                  )}
                </div>
                <div className={`w-3 h-3 rounded-full ${dataStatus.hasData ? "bg-green-500" : "bg-gray-400"}`} />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Configuração do Contrato */}
        <Card>
          <CardHeader>
            <CardTitle>Configuração do Contrato</CardTitle>
            <CardDescription>
              Defina os parâmetros básicos do contrato para cálculos de indicadores
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="text-sm font-medium">
                    Data de Assinatura (AS)
                  </label>
                  <Input
                    type="date"
                    name="contractSignatureDate"
                    value={formData.contractSignatureDate}
                    onChange={handleInputChange}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">
                    Valor Total do Contrato (R$)
                  </label>
                  <Input
                    type="number"
                    name="totalContractValue"
                    value={formData.totalContractValue}
                    onChange={handleInputChange}
                    placeholder="0.00"
                    step="0.01"
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">
                    Total de Pontos Programados
                  </label>
                  <Input
                    type="number"
                    name="totalPlannedPoints"
                    value={formData.totalPlannedPoints}
                    onChange={handleInputChange}
                    placeholder="0.00"
                    step="0.01"
                    required
                    className="mt-1"
                  />
                </div>
              </div>

              {config && config.value_per_point && (
                <div className="bg-blue-50 border border-blue-200 rounded p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-blue-600" />
                    <span className="text-blue-900">
                      Valor por ponto: R${" "}
                      {parseFloat(config.value_per_point.toString()).toFixed(4)}
                    </span>
                  </div>
                </div>
              )}

              <Button type="submit" disabled={saveConfig.isPending}>
                {saveConfig.isPending ? "Salvando..." : "Salvar Configuração"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Criar Novo Projeto */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5" />
              Criar Novo Projeto
            </CardTitle>
            <CardDescription>
              Crie um novo projeto para começar a importar dados
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateProject} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">
                    ID do Projeto
                  </label>
                  <Input
                    type="text"
                    name="projectId"
                    value={projectForm.projectId}
                    onChange={handleProjectInputChange}
                    placeholder="Ex: OCERJ-2026"
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">
                    Nome do Projeto
                  </label>
                  <Input
                    type="text"
                    name="projectName"
                    value={projectForm.projectName}
                    onChange={handleProjectInputChange}
                    placeholder="Ex: Obra OCERJ 2026"
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">
                    Data de Início
                  </label>
                  <Input
                    type="date"
                    name="planStartDate"
                    value={projectForm.planStartDate}
                    onChange={handleProjectInputChange}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">
                    Data de Término
                  </label>
                  <Input
                    type="date"
                    name="planEndDate"
                    value={projectForm.planEndDate}
                    onChange={handleProjectInputChange}
                    required
                    className="mt-1"
                  />
                </div>
              </div>

              <Button type="submit" disabled={createProject.isPending} className="w-full">
                {createProject.isPending ? "Criando..." : "Criar Projeto"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Importação de Planilha Primavera */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5" />
              Importar Planilha (Primavera)
            </CardTitle>
            <CardDescription>
              Importe a planilha do Primavera P6 com dados de avanço e pontos
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleFileUpload} className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded p-3 text-sm mb-4">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
                  <div className="text-amber-900">
                    <p className="font-medium">Formato esperado:</p>
                    <p className="text-xs mt-1">
                      Planilha Excel com colunas: Activity ID, Activity Name, Original Duration, 
                      Nonlabor Units % Complete, Activity Status, BL Project Start, BL Project Finish, 
                      Start, Finish, Budgeted Nonlabor Units, Actual Nonlabor Units, # Qtd EAP
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="hidden"
                  id="excel-file"
                />
                <label
                  htmlFor="excel-file"
                  className="flex flex-col items-center cursor-pointer"
                >
                  <Upload className="w-8 h-8 text-gray-400 mb-2" />
                  <span className="text-sm font-medium">
                    {selectedFile ? selectedFile.name : "Clique para selecionar planilha Excel"}
                  </span>
                  <span className="text-xs text-gray-500 mt-1">
                    Formatos: .xlsx, .xls, .csv
                  </span>
                </label>
              </div>

              <Button
                type="submit"
                disabled={!selectedFile || importExcel.isPending}
                className="w-full"
              >
                {importExcel.isPending ? "Importando..." : "Importar Planilha"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Importação de Planilha EAP */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5" />
              Importar EAP (Financeiro Mensal)
            </CardTitle>
            <CardDescription>
              Importe a planilha de EAP com os valores financeiros mensais por atividade
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleEAPUpload} className="space-y-4">
              <div className="bg-indigo-50 border border-indigo-200 rounded p-3 text-sm mb-4">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-indigo-600 mt-0.5 flex-shrink-0" />
                  <div className="text-indigo-900">
                    <p className="font-medium">Formato esperado:</p>
                    <p className="text-xs mt-1">
                      Planilha Excel com colunas: Activity ID, fev-2026, mar-2026, ... jan-2028
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => setSelectedEAPFile(e.target.files?.[0] || null)}
                  className="hidden"
                  id="eap-file"
                />
                <label
                  htmlFor="eap-file"
                  className="flex flex-col items-center cursor-pointer"
                >
                  <Upload className="w-8 h-8 text-gray-400 mb-2" />
                  <span className="text-sm font-medium">
                    {selectedEAPFile ? selectedEAPFile.name : "Clique para selecionar planilha EAP"}
                  </span>
                  <span className="text-xs text-gray-500 mt-1">
                    Formatos: .xlsx, .xls, .csv
                  </span>
                </label>
              </div>

              <Button
                type="submit"
                disabled={!selectedEAPFile || importEAP.isPending}
                className="w-full"
                variant="secondary"
              >
                {importEAP.isPending ? "Importando..." : "Importar EAP"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Histórico de Importações */}
        <Card>
          <CardHeader>
            <CardTitle>Histórico de Importações</CardTitle>
            <CardDescription>
              Últimas importações de planilhas
            </CardDescription>
          </CardHeader>
          <CardContent>
            {importHistory && importHistory.length > 0 ? (
              <div className="space-y-3">
                {importHistory.slice(0, 5).map((imp: any) => (
                  <div
                    key={imp.id}
                    className="flex justify-between items-start p-3 bg-gray-50 rounded border border-gray-200"
                  >
                    <div>
                      <p className="font-medium text-sm">{imp.fileName}</p>
                      <p className="text-xs text-gray-500">
                        {imp.totalActivities} atividades • Versão {imp.version}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">
                        {imp.importedAt ? format(new Date(imp.importedAt), "dd/MM/yyyy HH:mm") : "Data não disponível"}
                      </p>
                    </div>
                    <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">Nenhuma importação realizada ainda</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal de Confirmação de Reset */}
      <Dialog open={showResetDialog} onOpenChange={setShowResetDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              Resetar Dados do Projeto
            </DialogTitle>
            <DialogDescription>
              Esta ação irá remover permanentemente todos os dados do projeto atual, incluindo:
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
              <li>Todas as atividades importadas</li>
              <li>Programação semanal</li>
              <li>Atividades excluídas</li>
              <li>Avanços diários registrados</li>
              <li>Histórico de reprogramações</li>
              <li>Dados da Curva S</li>
              <li>Dados financeiros da EAP</li>
            </ul>
            <div className="bg-yellow-50 border border-yellow-200 rounded p-3">
              <p className="text-sm text-yellow-800">
                ⚠️ A configuração do contrato e os projetos serão mantidos.
              </p>
              <p className="text-sm text-yellow-800 mt-1">
                ⚠️ Esta ação não pode ser desfeita.
              </p>
            </div>
            <div>
              <Label>Digite <span className="font-mono font-bold">RESETAR</span> para confirmar</Label>
              <Input
                type="text"
                placeholder="RESETAR"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowResetDialog(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleResetData}
              disabled={resetDataMutation.isPending || resetConfirmText !== "RESETAR"}
            >
              {resetDataMutation.isPending ? "Resetando..." : "Confirmar Reset"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}