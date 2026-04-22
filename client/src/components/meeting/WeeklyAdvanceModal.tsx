import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { format, eachDayOfInterval } from "date-fns";
import { ptBR } from "date-fns/locale";
import { TrendingUp, AlertCircle } from "lucide-react";

interface WeeklyAdvanceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: any;
  weekStartDate: Date;
  weekEndDate: Date;
  onSave: (dailyAdvances: { date: string; percent: number }[], notes: string) => Promise<void>;
}

export function WeeklyAdvanceModal({
  open,
  onOpenChange,
  task,
  weekStartDate,
  weekEndDate,
  onSave,
}: WeeklyAdvanceModalProps) {
  const [dailyAdvances, setDailyAdvances] = useState<Map<string, number>>(new Map());
  const [notes, setNotes] = useState("");
  const [totalPercent, setTotalPercent] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  const weekDays = eachDayOfInterval({
    start: weekStartDate,
    end: weekEndDate,
  });

  const getDayType = (date: Date) => {
    const day = date.getDay();
    if (day === 0) return "Domingo (não útil)";
    if (day === 6) return "Sábado (meio período)";
    return "Dia útil";
  };

  useEffect(() => {
    let sum = 0;
    dailyAdvances.forEach((value) => {
      sum += value;
    });
    setTotalPercent(Math.min(100, sum));
  }, [dailyAdvances]);

  const handlePercentChange = (dateStr: string, value: string) => {
    const numValue = parseFloat(value) || 0;
    const newMap = new Map(dailyAdvances);
    
    if (numValue === 0) {
      newMap.delete(dateStr);
    } else {
      newMap.set(dateStr, Math.min(100, Math.max(0, numValue)));
    }
    
    setDailyAdvances(newMap);
  };

  const handleSave = async () => {
    if (totalPercent === 0) {
      alert("Informe pelo menos um percentual de avanço");
      return;
    }

    if (totalPercent > 100) {
      alert("O total de avanço não pode ultrapassar 100%");
      return;
    }

    setIsSaving(true);
    try {
      const advances = Array.from(dailyAdvances.entries()).map(([date, percent]) => ({
        date,
        percent,
      }));
      await onSave(advances, notes);
      onOpenChange(false);
      setDailyAdvances(new Map());
      setNotes("");
    } catch (error) {
      console.error("Erro ao salvar avanço:", error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClose = () => {
    onOpenChange(false);
    setDailyAdvances(new Map());
    setNotes("");
  };

  const currentPhysicalComplete = task?.physicalCompletePct || 0;
  const plannedPercent = task?.plannedPercent || 0;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            Avanço Semanal
          </DialogTitle>
          <DialogDescription>
            {task?.activityId} - {task?.activityName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="bg-blue-50 p-3 rounded-lg space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-blue-700">Avanço atual:</span>
              <span className="font-bold text-blue-800">{currentPhysicalComplete.toFixed(1)}%</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-blue-700">Planejado para esta semana:</span>
              <span className="font-bold text-blue-800">{plannedPercent.toFixed(1)}%</span>
            </div>
          </div>

          <div>
            <Label className="font-semibold mb-2 block">Distribuir avanço pelos dias</Label>
            <div className="space-y-2">
              {weekDays.map((day) => {
                const dateStr = format(day, "yyyy-MM-dd");
                const dayType = getDayType(day);
                const isSunday = day.getDay() === 0;
                const isSaturday = day.getDay() === 6;
                
                return (
                  <div key={dateStr} className="flex items-center gap-3 p-2 border rounded-lg">
                    <div className="w-32">
                      <p className="font-medium text-sm">
                        {format(day, "EEEE", { locale: ptBR })}
                      </p>
                      <p className="text-xs text-gray-400">
                        {format(day, "dd/MM/yyyy")}
                      </p>
                    </div>
                    <div className="flex-1">
                      <p className="text-xs text-gray-500 mb-1">{dayType}</p>
                      <Input
                        type="number"
                        step="0.5"
                        min="0"
                        max={isSunday ? 0 : isSaturday ? 50 : 100}
                        placeholder="%"
                        value={dailyAdvances.get(dateStr) || ""}
                        onChange={(e) => handlePercentChange(dateStr, e.target.value)}
                        disabled={isSunday}
                        className="w-24"
                      />
                    </div>
                    {isSunday && (
                      <span className="text-xs text-gray-400">(Feriado/Domingo)</span>
                    )}
                    {isSaturday && (
                      <span className="text-xs text-gray-400">(Máx 50%)</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className={`p-3 rounded-lg ${totalPercent > 0 ? 'bg-green-50' : 'bg-gray-50'}`}>
            <div className="flex justify-between items-center">
              <span className="font-medium">Total da semana:</span>
              <span className={`text-xl font-bold ${totalPercent > 0 ? 'text-green-600' : 'text-gray-600'}`}>
                {totalPercent.toFixed(1)}%
              </span>
            </div>
            {totalPercent > 0 && totalPercent < 100 && (
              <div className="mt-2">
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-green-600 h-2 rounded-full transition-all"
                    style={{ width: `${totalPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <Label>Observações (opcional)</Label>
            <Textarea
              placeholder="Adicione observações sobre o avanço desta semana..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
            />
          </div>

          {totalPercent < plannedPercent && totalPercent > 0 && (
            <div className="bg-yellow-50 p-3 rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5" />
              <p className="text-sm text-yellow-800">
                O avanço registrado ({totalPercent}%) é menor que o planejado ({plannedPercent}%).
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Cancelar
          </Button>
          <Button 
            onClick={handleSave} 
            disabled={totalPercent === 0 || totalPercent > 100 || isSaving}
            className="bg-blue-600 hover:bg-blue-700"
          >
            {isSaving ? "Salvando..." : `Registrar Avanço (${totalPercent.toFixed(1)}%)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}