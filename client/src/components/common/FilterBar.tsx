import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface FilterBarProps {
  areas: string[];
  disciplines: string[];
  onFilterChange: (filters: { area: string; discipline: string; search: string }) => void;
  initialArea?: string;
  initialDiscipline?: string;
  initialSearch?: string;
  showAreaFilter?: boolean;
  showDisciplineFilter?: boolean;
  showSearchFilter?: boolean;
}

export function FilterBar({
  areas,
  disciplines,
  onFilterChange,
  initialArea = "all",
  initialDiscipline = "all",
  initialSearch = "",
  showAreaFilter = true,
  showDisciplineFilter = true,
  showSearchFilter = true,
}: FilterBarProps) {
  const [selectedArea, setSelectedArea] = useState(initialArea);
  const [selectedDiscipline, setSelectedDiscipline] = useState(initialDiscipline);
  const [searchTerm, setSearchTerm] = useState(initialSearch);

  useEffect(() => {
    onFilterChange({
      area: selectedArea,
      discipline: selectedDiscipline,
      search: searchTerm,
    });
  }, [selectedArea, selectedDiscipline, searchTerm]);

  const handleClearFilters = () => {
    setSelectedArea("all");
    setSelectedDiscipline("all");
    setSearchTerm("");
  };

  const hasActiveFilters = selectedArea !== "all" || selectedDiscipline !== "all" || searchTerm !== "";

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-4 flex-wrap">
          {showAreaFilter && areas.length > 0 && (
            <div className="flex-1 min-w-[180px]">
              <Label className="font-medium">Área:</Label>
              <Select value={selectedArea} onValueChange={setSelectedArea}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Todas as Áreas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as Áreas</SelectItem>
                  {areas.map((area) => (
                    <SelectItem key={area} value={area}>
                      {area}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {showDisciplineFilter && disciplines.length > 0 && (
            <div className="flex-1 min-w-[200px]">
              <Label className="font-medium">Disciplina:</Label>
              <Select value={selectedDiscipline} onValueChange={setSelectedDiscipline}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Todas as Disciplinas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as Disciplinas</SelectItem>
                  {disciplines.map((discipline) => (
                    <SelectItem key={discipline} value={discipline}>
                      {discipline}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {showSearchFilter && (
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
          )}

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={handleClearFilters} className="mt-6">
              <X className="w-4 h-4 mr-1" />
              Limpar Filtros
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}