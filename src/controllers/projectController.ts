import * as vscode from 'vscode';
import { ProjectModel } from '../models/projectModel';
import { errored, Loadable, loaded, loading } from '../util/loadable';
import { findTopLevelComposeProjects, ProjectMetadata } from '../util/project';
import { DisposableCollector } from '../util/disposableCollector';
import { COMPOSE_FILE_GLOB } from '../util/composeFile';
import { LatestAbortableWork } from '../util/latestAbortableWork';
import { TopoCli } from '../services/topoCli';
import { PsOutput } from '../services/topoCliSchema';
import { ContainerItem } from '../util/types';
import { TargetModel } from '../models/targetModel';
import { showAndLogError } from '../util/showAndLog';
import { isProjectComposePathDeleted } from '../util/isProjectComposePathDeleted';
import { resolveTaskDefinition, TaskCommand } from '../tasks/taskFactory';
import { isTargetConnected } from '../util/assertTargetReady';

async function loadContainers(
    topoCli: TopoCli,
    target: string,
    project: ProjectMetadata,
): Promise<Loadable<ContainerItem[]>> {
    let psResult: PsOutput;
    try {
        psResult = await topoCli.ps(target, project.composeFileUri.fsPath);
    } catch (error) {
        return errored(error);
    }

    const containers = psResult.containers.map((container) => ({
        ...container,
        target,
        composeFileUri: project.composeFileUri,
    }));
    return loaded(containers);
}

export class ProjectController implements vscode.Disposable {
    private readonly disposables = new DisposableCollector();
    private readonly projectRefresh = new LatestAbortableWork();
    private readonly projectContainersRefresh = new LatestAbortableWork();

    constructor(
        private readonly model: ProjectModel,
        private readonly topoCli: TopoCli,
        private readonly targetModel: TargetModel,
    ) {
        const composeFileWatcher =
            vscode.workspace.createFileSystemWatcher(COMPOSE_FILE_GLOB);
        const projectComposePathDeleteWatcher =
            vscode.workspace.createFileSystemWatcher('**', true, true, false);
        const refresh = async (): Promise<void> => {
            await this.refreshProjects();
        };
        const refreshWhenProjectComposePathDeleted = async (
            deletedUri: vscode.Uri,
        ): Promise<void> => {
            const projects = this.model.projects;
            if (projects.status !== 'loaded') {
                return;
            }

            if (isProjectComposePathDeleted(projects.data, deletedUri.fsPath)) {
                await this.refreshProjects();
            }
        };

        this.disposables.collect(
            this.projectRefresh,
            this.projectContainersRefresh,
            composeFileWatcher,
            projectComposePathDeleteWatcher,
            composeFileWatcher.onDidCreate(refresh),
            composeFileWatcher.onDidChange(refresh),
            projectComposePathDeleteWatcher.onDidDelete(
                refreshWhenProjectComposePathDeleted,
            ),
            vscode.workspace.onDidChangeWorkspaceFolders(refresh),
            this.targetModel.onSelectedChanged(() => {
                this.clearProjectContainers();
            }),
            this.targetModel.onHealthChanged(() => {
                void this.refreshProjectContainersCommandHandler();
            }),
            vscode.tasks.onDidEndTaskProcess((event) => {
                void this.refreshProjectContainersWhenTaskEnds(event);
            }),
        );
    }

    public async refreshProjects(): Promise<void> {
        this.model.setProjects(loading(this.model.projects));

        try {
            const projects = await this.projectRefresh.run(() =>
                findTopLevelComposeProjects(
                    vscode.workspace.workspaceFolders ?? [],
                ),
            );
            if (projects === undefined) {
                return;
            }

            this.model.setProjects(loaded(projects));
            await this.refreshProjectContainersCommandHandler();
        } catch (error) {
            this.model.setProjects(errored(error));
            this.clearProjectContainers();
        }
    }

    public async refreshProjectContainersCommandHandler(): Promise<void> {
        const target = this.targetModel.selected;
        const projects = this.model.projects;
        if (!target || projects.status !== 'loaded') {
            return this.clearProjectContainers();
        }

        const health = this.targetModel.selectedTargetHealth;
        if (health.loading) {
            return;
        } else if (
            health.status !== 'loaded' ||
            !isTargetConnected(health.data)
        ) {
            return this.clearProjectContainers();
        }

        try {
            await this.projectContainersRefresh.run(async (signal) => {
                const promises = projects.data.map((project) =>
                    this.loadProjectContainers(project, target, signal),
                );
                await Promise.all(promises);
            });
        } catch (err) {
            showAndLogError('Failed to refresh project containers', err);
        }
    }

    public clearProjectContainers(): void {
        this.projectContainersRefresh.abort();
        this.model.clearProjectContainers();
    }

    private async refreshProjectContainersWhenTaskEnds(
        event: vscode.TaskProcessEndEvent,
    ): Promise<void> {
        const definition = resolveTaskDefinition(
            event.execution.task.definition,
        );
        if (
            !definition ||
            (definition.command !== TaskCommand.Deploy &&
                definition.command !== TaskCommand.Stop)
        ) {
            return;
        }

        await this.refreshProjectContainersCommandHandler();

        if (definition.command !== TaskCommand.Deploy || event.exitCode !== 0) {
            return;
        }

        const projects = this.model.projects;
        if (projects.status !== 'loaded') {
            return;
        }

        const targetArgumentIndex = definition.args.indexOf('--target');
        if (targetArgumentIndex === -1) {
            return;
        }
        const deployedTarget = definition.args[targetArgumentIndex + 1];
        if (deployedTarget !== this.targetModel.selected) {
            return;
        }

        const workingDirectory = definition.options?.cwd;
        if (!workingDirectory) {
            return;
        }

        const deployedProject = projects.data.find(
            (project) => project.uri.fsPath === workingDirectory,
        );
        if (deployedProject) {
            this.model.notifyProjectDeployed(deployedProject);
        }
    }

    private async loadProjectContainers(
        project: ProjectMetadata,
        target: string,
        signal: AbortSignal,
    ): Promise<void> {
        const oldContainers = this.model.getProjectContainers(project);
        this.model.setProjectContainers(project, loading(oldContainers));
        const containers = await loadContainers(this.topoCli, target, project);
        signal.throwIfAborted();
        this.model.setProjectContainers(project, containers);
    }

    public dispose(): void {
        this.disposables.dispose();
    }
}
