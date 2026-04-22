import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Edit2, Building2, Save } from "lucide-react";
import { toast } from "sonner";

export default function Companies() {
  const [isOpen, setIsOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<any>(null);
  const [showContractFields, setShowContractFields] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    cnpj: "",
    address: "",
    phone: "",
    email: "",
    // Campos do contrato
    contract_signature_date: "",
    total_contract_value: "",
    total_scheduled_points: "",
  });

  const utils = trpc.useUtils();

  const { data: companiesData, isLoading, refetch } = trpc.company.listCompanies.useQuery({});
  
  const createMutation = trpc.company.createCompany.useMutation({
    onSuccess: () => {
      toast.success("Empresa criada com sucesso");
      setIsOpen(false);
      resetForm();
      refetch();
      utils.company.listCompanies.invalidate();
    },
    onError: (error: any) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  const updateMutation = trpc.company.updateCompany.useMutation({
    onSuccess: async () => {
      toast.success("Empresa atualizada com sucesso");
      
      // Se houver dados do contrato, atualizar também
      if (showContractFields && editingCompany && (
        formData.contract_signature_date !== editingCompany.contract?.contract_signature_date?.split('T')[0] ||
        formData.total_contract_value !== editingCompany.contract?.total_contract_value?.toString() ||
        formData.total_scheduled_points !== editingCompany.contract?.total_scheduled_points?.toString()
      )) {
        await updateContractMutation.mutateAsync({
          company_id: editingCompany.id,
          contract_signature_date: formData.contract_signature_date || undefined,
          total_contract_value: formData.total_contract_value || undefined,
          total_scheduled_points: formData.total_scheduled_points || undefined,
        });
      }
      
      setIsOpen(false);
      resetForm();
      refetch();
      utils.company.listCompanies.invalidate();
    },
    onError: (error: any) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  const updateContractMutation = trpc.company.updateContract.useMutation({
    onSuccess: () => {
      toast.success("Contrato atualizado com sucesso");
    },
    onError: (error: any) => {
      toast.error(`Erro ao atualizar contrato: ${error.message}`);
    },
  });

  const resetForm = () => {
    setFormData({ 
      name: "", 
      cnpj: "", 
      address: "", 
      phone: "", 
      email: "",
      contract_signature_date: "",
      total_contract_value: "",
      total_scheduled_points: "",
    });
    setEditingCompany(null);
    setShowContractFields(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const submitData: any = {
      name: formData.name,
      cnpj: formData.cnpj,
      address: formData.address,
      phone: formData.phone,
      email: formData.email,
    };
    
    if (editingCompany) {
      // Atualizar empresa
      updateMutation.mutate({ id: editingCompany.id, ...submitData });
    } else {
      // Criar nova empresa com contrato
      if (showContractFields) {
        if (formData.contract_signature_date) {
          submitData.contract_signature_date = formData.contract_signature_date;
        }
        if (formData.total_contract_value) {
          submitData.total_contract_value = formData.total_contract_value;
        }
        if (formData.total_scheduled_points) {
          submitData.total_scheduled_points = formData.total_scheduled_points;
        }
      }
      createMutation.mutate(submitData);
    }
  };

  const handleEdit = (company: any) => {
    setEditingCompany(company);
    setFormData({
      name: company.name || "",
      cnpj: company.cnpj || "",
      address: company.address || "",
      phone: company.phone || "",
      email: company.email || "",
      contract_signature_date: company.contract?.contract_signature_date 
        ? new Date(company.contract.contract_signature_date).toISOString().split('T')[0] 
        : "",
      total_contract_value: company.contract?.total_contract_value?.toString() || "",
      total_scheduled_points: company.contract?.total_scheduled_points?.toString() || "",
    });
    setShowContractFields(!!company.contract);
    setIsOpen(true);
  };

  const companies = companiesData?.companies || [];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Empresas</h1>
            <p className="text-gray-600 mt-1">Gerencie as empresas do sistema</p>
          </div>
          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => resetForm()}>
                <Plus className="w-4 h-4 mr-2" />
                Nova Empresa
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>{editingCompany ? "Editar Empresa" : "Nova Empresa"}</DialogTitle>
                <DialogDescription>
                  Preencha os dados da empresa
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <Label>Nome da Empresa *</Label>
                    <Input
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label>CNPJ</Label>
                    <Input
                      value={formData.cnpj}
                      onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })}
                      placeholder="00.000.000/0000-00"
                    />
                  </div>
                  <div>
                    <Label>Telefone</Label>
                    <Input
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>E-mail</Label>
                    <Input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Label>Endereço</Label>
                    <Textarea
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    />
                  </div>
                </div>

                {/* Campos do Contrato */}
                <div className="border-t pt-4 mt-2">
                  <div className="flex justify-between items-center mb-3">
                    <Label className="font-semibold">Dados do Contrato</Label>
                    {!editingCompany && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowContractFields(!showContractFields)}
                      >
                        {showContractFields ? "Ocultar" : "Adicionar Contrato"}
                      </Button>
                    )}
                  </div>
                  
                  {(showContractFields || editingCompany) && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <Label>Data de Assinatura</Label>
                        <Input
                          type="date"
                          value={formData.contract_signature_date}
                          onChange={(e) => setFormData({ ...formData, contract_signature_date: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label>Valor Total do Contrato (R$)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.total_contract_value}
                          onChange={(e) => setFormData({ ...formData, total_contract_value: e.target.value })}
                          placeholder="0,00"
                        />
                      </div>
                      <div>
                        <Label>Total de Pontos Programados</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.total_scheduled_points}
                          onChange={(e) => setFormData({ ...formData, total_scheduled_points: e.target.value })}
                          placeholder="0,00"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                    {createMutation.isPending || updateMutation.isPending ? "Salvando..." : "Salvar"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Lista de Empresas</CardTitle>
            <CardDescription>
              Todas as empresas cadastradas no sistema
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-gray-500">Carregando...</div>
            ) : companies.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>CNPJ</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Contrato</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {companies.map((company: any) => (
                    <TableRow key={company.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-gray-400" />
                          {company.name}
                        </div>
                      </TableCell>
                      <TableCell>{company.cnpj || "-"}</TableCell>
                      <TableCell>{company.phone || "-"}</TableCell>
                      <TableCell>{company.email || "-"}</TableCell>
                      <TableCell>
                        {company.contract ? (
                          <Badge className="bg-green-100 text-green-800">Configurado</Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">Pendente</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {company.is_active ? (
                          <Badge className="bg-green-100 text-green-800">Ativo</Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-red-100 text-red-800">Inativo</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => handleEdit(company)}>
                          <Edit2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8 text-gray-500">
                Nenhuma empresa cadastrada
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}