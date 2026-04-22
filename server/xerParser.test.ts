import { describe, expect, it } from "vitest";
import { validateXerData, XerData } from "./xerParser";

describe("XER Parser", () => {
  describe("validateXerData", () => {
    it("deve retornar erro se projeto não tiver ID", () => {
      const data: XerData = {
        project: {
          projectId: "",
          projectName: "Test",
        },
        wbs: [],
        tasks: [],
        taskPredecessors: [],
        resources: [],
        taskResources: [],
      };

      const errors = validateXerData(data);
      expect(errors).toContain("Projeto sem ID");
    });

    it("deve retornar erro se não houver atividades", () => {
      const data: XerData = {
        project: {
          projectId: "P1",
          projectName: "Test",
        },
        wbs: [],
        tasks: [],
        taskPredecessors: [],
        resources: [],
        taskResources: [],
      };

      const errors = validateXerData(data);
      expect(errors).toContain("Nenhuma atividade encontrada");
    });

    it("deve retornar erro se atividade referenciar WBS inexistente", () => {
      const data: XerData = {
        project: {
          projectId: "P1",
          projectName: "Test",
        },
        wbs: [
          {
            wbsId: "WBS1",
            projectId: "P1",
            wbsName: "Phase 1",
            level: 0,
          },
        ],
        tasks: [
          {
            taskId: "T1",
            projectId: "P1",
            taskName: "Task 1",
            wbsId: "WBS_INVALID",
            physicalCompletePct: 0,
            drivingPathFlag: false,
          },
        ],
        taskPredecessors: [],
        resources: [],
        taskResources: [],
      };

      const errors = validateXerData(data);
      expect(errors.some((e) => e.includes("WBS_INVALID"))).toBe(true);
    });

    it("deve retornar erro se dependência referenciar tarefa inexistente", () => {
      const data: XerData = {
        project: {
          projectId: "P1",
          projectName: "Test",
        },
        wbs: [],
        tasks: [
          {
            taskId: "T1",
            projectId: "P1",
            taskName: "Task 1",
            physicalCompletePct: 0,
            drivingPathFlag: false,
          },
        ],
        taskPredecessors: [
          {
            taskId: "T1",
            predecessorTaskId: "T_INVALID",
            predecessorType: "FS",
            lagHours: 0,
          },
        ],
        resources: [],
        taskResources: [],
      };

      const errors = validateXerData(data);
      expect(errors.some((e) => e.includes("T_INVALID"))).toBe(true);
    });

    it("deve validar dados corretos sem erros", () => {
      const data: XerData = {
        project: {
          projectId: "P1",
          projectName: "Test Project",
        },
        wbs: [
          {
            wbsId: "WBS1",
            projectId: "P1",
            wbsName: "Phase 1",
            level: 0,
          },
        ],
        tasks: [
          {
            taskId: "T1",
            projectId: "P1",
            taskName: "Task 1",
            wbsId: "WBS1",
            physicalCompletePct: 50,
            drivingPathFlag: false,
          },
          {
            taskId: "T2",
            projectId: "P1",
            taskName: "Task 2",
            wbsId: "WBS1",
            physicalCompletePct: 0,
            drivingPathFlag: false,
          },
        ],
        taskPredecessors: [
          {
            taskId: "T2",
            predecessorTaskId: "T1",
            predecessorType: "FS",
            lagHours: 0,
          },
        ],
        resources: [],
        taskResources: [],
      };

      const errors = validateXerData(data);
      expect(errors).toHaveLength(0);
    });
  });
});
