import { ProjectController } from './projectController';
import { ProjectModel } from '../models/projectModel';
import { findTopLevelComposeProjects, ProjectMetadata } from '../util/project';
import { errored, loaded, loading, unloaded } from '../util/loadable';
import * as vscode from 'vscode';
import { mutable } from '../util/test/mutable';
import { mock } from 'vitest-mock-extended';
import { TopoCli } from '../services/topoCli';
import { PsOutput } from '../services/topoCliSchema';
import type { TargetHealth } from '../util/healthReport';
import { TargetModel } from '../models/targetModel';
import { PRIMARY_PROCESSING_DOMAIN, TOPO_TASK_TYPE } from '../manifest';
import { TaskCommand } from '../tasks/taskFactory';

vi.mock('../util/project');

const target = 'user@topo.local';
const projects: ProjectMetadata[] = [
    {
        name: 'demo',
        uri: vscode.Uri.file('/fake/workspace/demo'),
        composeFileUri: vscode.Uri.file('/fake/workspace/demo/compose.yaml'),
        workspaceIndex: 0,
        workspaceName: 'workspace',
    },
];
const otherProject: ProjectMetadata = {
    name: 'other',
    uri: vscode.Uri.file('/fake/workspace/other'),
    composeFileUri: vscode.Uri.file('/fake/workspace/other/compose.yaml'),
    workspaceIndex: 0,
    workspaceName: 'workspace',
};
const workspaceFolder: vscode.WorkspaceFolder = {
    uri: vscode.Uri.file('/fake/workspace'),
    name: 'workspace',
    index: 0,
};
const connectedTargetHealth: TargetHealth = {
    capabilities: [
        {
            name: 'Deployment',
            checks: [
                {
                    name: 'Connectivity',
                    location: 'target',
                    status: 'ok',
                    value: 'connected',
                },
            ],
        },
    ],
};
const psOutput: PsOutput = {
    containers: [
        {
            id: 'abc123',
            names: 'demo-app-1',
            service: 'app',
            image: 'demo-app',
            status: 'Up 1 minute',
            state: 'running',
            processingDomain: PRIMARY_PROCESSING_DOMAIN,
            address: 'localhost:8000',
        },
    ],
};

describe('ProjectController', () => {
    const originalOnDidEndTaskProcess = vscode.tasks.onDidEndTaskProcess;
    let taskEndListener:
        ((event: vscode.TaskProcessEndEvent) => void) | undefined;

    beforeEach(() => {
        mutable(vscode.workspace).workspaceFolders = [workspaceFolder];
        taskEndListener = undefined;
        mutable(vscode.tasks).onDidEndTaskProcess = (callback, thisArg) => {
            taskEndListener = thisArg ? callback.bind(thisArg) : callback;
            return { dispose: vi.fn() };
        };
    });

    afterEach(() => {
        mutable(vscode.workspace).workspaceFolders = undefined;
        mutable(vscode.tasks).onDidEndTaskProcess = originalOnDidEndTaskProcess;
    });

    const endTask = (
        definition: vscode.TaskDefinition,
        exitCode: number | undefined = 0,
    ): void => {
        const task = new vscode.Task(
            definition,
            vscode.TaskScope.Workspace,
            'Test task',
            'topo',
        );
        taskEndListener?.({
            execution: { task, terminate: vi.fn() },
            exitCode,
        });
    };

    it('refreshes projects when requested', async () => {
        vi.mocked(findTopLevelComposeProjects).mockResolvedValue(projects);
        const model = new ProjectModel();

        const controller = new ProjectController(
            model,
            mock<TopoCli>(),
            new TargetModel(),
        );
        await controller.refreshProjects();

        expect(findTopLevelComposeProjects).toHaveBeenCalledWith([
            workspaceFolder,
        ]);
        expect(model.projects).toStrictEqual(loaded(projects));
    });

    it('stores an error when project discovery fails', async () => {
        const error = new Error('scan failed');
        vi.mocked(findTopLevelComposeProjects).mockRejectedValue(error);
        const model = new ProjectModel();

        const controller = new ProjectController(
            model,
            mock<TopoCli>(),
            new TargetModel(),
        );
        await controller.refreshProjects();

        expect(model.projects).toStrictEqual(errored(error));
    });

    it('does not let stale refresh results overwrite newer projects', async () => {
        const staleProjects: ProjectMetadata[] = [
            {
                name: 'stale',
                uri: vscode.Uri.file('/fake/workspace/stale'),
                composeFileUri: vscode.Uri.file(
                    '/fake/workspace/stale/compose.yaml',
                ),
                workspaceIndex: 0,
                workspaceName: 'workspace',
            },
        ];
        const refreshResolvers: ((projects: ProjectMetadata[]) => void)[] = [];
        vi.mocked(findTopLevelComposeProjects).mockImplementation(
            () => new Promise((resolve) => refreshResolvers.push(resolve)),
        );
        const model = new ProjectModel();

        const controller = new ProjectController(
            model,
            mock<TopoCli>(),
            new TargetModel(),
        );
        const staleRefresh = controller.refreshProjects();
        const latestRefresh = controller.refreshProjects();

        expect(refreshResolvers).toHaveLength(2);
        refreshResolvers[1](projects);
        await latestRefresh;
        refreshResolvers[0](staleProjects);
        await staleRefresh;

        await vi.waitFor(() => {
            expect(model.projects).toStrictEqual(loaded(projects));
        });
    });

    it('loads containers for all projects at once', async () => {
        const targetModel = new TargetModel();
        targetModel.setSelected(target);
        targetModel.setSelectedTargetHealth(loaded(connectedTargetHealth));
        const model = new ProjectModel();
        model.setProjects(loaded([projects[0], otherProject]));
        const topoCli = mock<TopoCli>();
        topoCli.ps.mockResolvedValue(psOutput);
        const controller = new ProjectController(model, topoCli, targetModel);

        await controller.refreshProjectContainersCommandHandler();

        expect(topoCli.ps).toHaveBeenCalledWith(
            target,
            projects[0].composeFileUri.fsPath,
        );
        expect(topoCli.ps).toHaveBeenCalledWith(
            target,
            otherProject.composeFileUri.fsPath,
        );
        expect(model.getProjectContainers(projects[0])).toEqual(
            loaded([
                {
                    ...psOutput.containers[0],
                    target,
                    composeFileUri: projects[0].composeFileUri,
                },
            ]),
        );
        expect(model.getProjectContainers(otherProject)).toEqual(
            loaded([
                {
                    ...psOutput.containers[0],
                    target,
                    composeFileUri: otherProject.composeFileUri,
                },
            ]),
        );
    });

    it.each([
        { command: TaskCommand.Deploy, exitCode: 0 },
        { command: TaskCommand.Stop, exitCode: 1 },
    ])(
        'refreshes containers whenever a Topo $command task ends',
        ({ command, exitCode }) => {
            const targetModel = new TargetModel();
            targetModel.setSelected(target);
            const controller = new ProjectController(
                new ProjectModel(),
                mock<TopoCli>(),
                targetModel,
            );
            const refresh = vi
                .spyOn(controller, 'refreshProjectContainersCommandHandler')
                .mockResolvedValue();

            endTask(
                {
                    type: TOPO_TASK_TYPE,
                    command,
                    args: ['--target', 'other.local'],
                },
                exitCode,
            );

            expect(refresh).toHaveBeenCalledOnce();
        },
    );

    it('notifies when a project is deployed successfully to the selected target', async () => {
        const targetModel = new TargetModel();
        targetModel.setSelected(target);
        const model = new ProjectModel();
        model.setProjects(loaded(projects));
        const onProjectDeployed = vi.fn();
        model.onProjectDeployed(onProjectDeployed);
        const controller = new ProjectController(
            model,
            mock<TopoCli>(),
            targetModel,
        );
        vi.spyOn(
            controller,
            'refreshProjectContainersCommandHandler',
        ).mockResolvedValue();

        endTask({
            type: TOPO_TASK_TYPE,
            command: TaskCommand.Deploy,
            args: ['--file', 'compose.yaml', '--target', target],
            options: { cwd: projects[0].uri.fsPath },
        });

        await vi.waitFor(() => {
            expect(onProjectDeployed).toHaveBeenCalledWith(projects[0]);
        });
    });

    it.each([
        {
            scenario: 'deployment fails',
            command: TaskCommand.Deploy,
            exitCode: 1,
            taskTarget: target,
        },
        {
            scenario: 'task stops a project',
            command: TaskCommand.Stop,
            exitCode: 0,
            taskTarget: target,
        },
        {
            scenario: 'deployment targets a different device',
            command: TaskCommand.Deploy,
            exitCode: 0,
            taskTarget: 'other.local',
        },
    ])(
        'does not notify that a project was deployed when $scenario',
        async ({ command, exitCode, taskTarget }) => {
            const targetModel = new TargetModel();
            targetModel.setSelected(target);
            const model = new ProjectModel();
            model.setProjects(loaded(projects));
            const onProjectDeployed = vi.fn();
            model.onProjectDeployed(onProjectDeployed);
            const controller = new ProjectController(
                model,
                mock<TopoCli>(),
                targetModel,
            );
            const refresh = vi
                .spyOn(controller, 'refreshProjectContainersCommandHandler')
                .mockResolvedValue();

            endTask(
                {
                    type: TOPO_TASK_TYPE,
                    command,
                    args: ['--file', 'compose.yaml', '--target', taskTarget],
                    options: { cwd: projects[0].uri.fsPath },
                },
                exitCode,
            );

            await vi.waitFor(() => {
                expect(refresh).toHaveBeenCalledOnce();
            });
            expect(onProjectDeployed).not.toHaveBeenCalled();
        },
    );

    it.each([
        {
            type: 'shell',
            command: TaskCommand.Deploy,
        },
        {
            type: TOPO_TASK_TYPE,
            command: TaskCommand.Health,
        },
    ])(
        'does not refresh containers for a $type $command task',
        ({ type, command }) => {
            const targetModel = new TargetModel();
            targetModel.setSelected(target);
            const controller = new ProjectController(
                new ProjectModel(),
                mock<TopoCli>(),
                targetModel,
            );
            const refresh = vi
                .spyOn(controller, 'refreshProjectContainersCommandHandler')
                .mockResolvedValue();

            endTask({ type, command, args: [] });

            expect(refresh).not.toHaveBeenCalled();
        },
    );

    it('stores per-project errors without failing the whole refresh', async () => {
        const targetModel = new TargetModel();
        targetModel.setSelected(target);
        targetModel.setSelectedTargetHealth(loaded(connectedTargetHealth));
        const model = new ProjectModel();
        model.setProjects(loaded([projects[0], otherProject]));
        const topoCli = mock<TopoCli>();
        const error = new Error('ps failed');
        vi.when(topoCli.ps, { onUnmatched: 'throw' })
            .calledWith(target, projects[0].composeFileUri.fsPath)
            .thenResolve(psOutput)
            .calledWith(target, otherProject.composeFileUri.fsPath)
            .thenReject(error);
        const controller = new ProjectController(model, topoCli, targetModel);

        await controller.refreshProjectContainersCommandHandler();

        expect(model.getProjectContainers(projects[0])).toEqual(
            loaded([
                {
                    ...psOutput.containers[0],
                    target,
                    composeFileUri: projects[0].composeFileUri,
                },
            ]),
        );
        expect(model.getProjectContainers(otherProject)).toEqual(
            errored(error),
        );
    });

    it('keeps existing containers while target health is loading', async () => {
        const targetModel = new TargetModel();
        targetModel.setSelected(target);
        targetModel.setSelectedTargetHealth(
            loading(loaded(connectedTargetHealth)),
        );
        const model = new ProjectModel();
        model.setProjects(loaded(projects));
        model.setProjectContainers(projects[0], loaded([]));
        const controller = new ProjectController(
            model,
            mock<TopoCli>(),
            targetModel,
        );

        await controller.refreshProjectContainersCommandHandler();

        expect(model.getProjectContainers(projects[0])).toEqual(loaded([]));
    });

    it('clears containers when target connectivity is unhealthy', async () => {
        const targetModel = new TargetModel();
        targetModel.setSelected(target);
        targetModel.setSelectedTargetHealth(
            loaded({
                capabilities: [
                    {
                        name: 'Deployment',
                        checks: [
                            {
                                name: 'Connectivity',
                                location: 'target',
                                status: 'error',
                                value: 'connected',
                            },
                        ],
                    },
                ],
            }),
        );
        const model = new ProjectModel();
        model.setProjects(loaded(projects));
        model.setProjectContainers(projects[0], loaded([]));
        const controller = new ProjectController(
            model,
            mock<TopoCli>(),
            targetModel,
        );

        await controller.refreshProjectContainersCommandHandler();

        expect(model.getProjectContainers(projects[0])).toEqual(unloaded());
    });

    it('clears containers when projects are unavailable', async () => {
        const model = new ProjectModel();
        model.setProjectContainers(projects[0], loaded([]));
        const controller = new ProjectController(
            model,
            mock<TopoCli>(),
            new TargetModel(),
        );

        await controller.refreshProjectContainersCommandHandler();

        expect(model.getProjectContainers(projects[0])).toEqual(unloaded());
    });
});
