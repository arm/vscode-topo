import * as vscode from 'vscode';
import { CONTEXT_PROJECT_COUNT, PACKAGE_NAME } from '../manifest';
import { ProjectTreeItem } from './treeItems/projectTreeItem';
import { DisposableCollector } from '../util/disposableCollector';
import { ProjectModel } from '../models/projectModel';
import { ErrorTreeItem } from './treeItems/errorTreeItem';
import { LoadingTreeItem } from './treeItems/loadingTreeItem';
import { Loadable } from '../util/loadable';
import { ProjectMetadata } from '../util/project';
import { ProcessingDomainTreeItem } from './treeItems/processingDomainTreeItem';
import { ServiceTreeItem } from './treeItems/serviceTreeItem';
import { logError } from '../util/showAndLog';

function syncProjectCountContext(projects: Loadable<ProjectMetadata[]>): void {
    const count =
        projects.status === 'loaded' ? projects.data.length : undefined;
    void vscode.commands.executeCommand(
        'setContext',
        CONTEXT_PROJECT_COUNT,
        count,
    );
}

export class ProjectsTreeView
    implements vscode.TreeDataProvider<vscode.TreeItem>, vscode.Disposable
{
    public static readonly viewId = `${PACKAGE_NAME}.projects`;

    private readonly disposables = new DisposableCollector();
    private readonly projectContainerCounts = new Map<string, number>();
    private readonly projectsPendingExpansion = new Set<string>();
    private readonly treeView: vscode.TreeView<vscode.TreeItem>;

    private _onDidChangeTreeData = new vscode.EventEmitter<undefined>();
    public readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    constructor(private readonly model: ProjectModel) {
        this.treeView = vscode.window.createTreeView(ProjectsTreeView.viewId, {
            treeDataProvider: this,
            showCollapseAll: false,
        });
        syncProjectCountContext(this.model.projects);
        this.updateProjectContainerCounts();

        this.disposables.collect(
            this.treeView,
            this._onDidChangeTreeData,
            this.model.onProjectsChanged(() => {
                syncProjectCountContext(this.model.projects);
                this.updateProjectContainerCounts();
                this._onDidChangeTreeData.fire(undefined);
            }),
            this.model.onProjectContainersChanged(() => {
                this.updateProjectContainerCounts();
                this._onDidChangeTreeData.fire(undefined);
            }),
        );
    }

    public getChildren(element?: vscode.TreeItem): vscode.TreeItem[] {
        if (!element) {
            return this.getRootChildren();
        }

        if (
            element instanceof ProjectTreeItem ||
            element instanceof ProcessingDomainTreeItem ||
            element instanceof ServiceTreeItem
        ) {
            return element.getChildren();
        }

        return [];
    }

    public getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
        return element;
    }

    public getParent(): undefined {
        return undefined;
    }

    private getRootChildren(): vscode.TreeItem[] {
        const projects = this.model.projects;
        if (projects.status === 'errored') {
            return [new ErrorTreeItem('Failed to load projects', projects)];
        }

        if (projects.status === 'unloaded') {
            return [];
        }

        if (projects.loading) {
            return [new LoadingTreeItem('Loading projects')];
        }

        const showWorkspaceName =
            (vscode.workspace.workspaceFolders?.length ?? 0) > 1;
        return projects.data.map((project) =>
            this.createProjectTreeItem(project, showWorkspaceName),
        );
    }

    private createProjectTreeItem(
        project: ProjectMetadata,
        showWorkspaceName: boolean,
    ): ProjectTreeItem {
        const containers = this.model.getProjectContainers(project);
        const projectItem = new ProjectTreeItem(
            project,
            showWorkspaceName,
            containers,
        );

        if (
            this.projectsPendingExpansion.delete(project.composeFileUri.fsPath)
        ) {
            setTimeout(() => {
                void this.treeView
                    .reveal(projectItem, {
                        expand: true,
                        select: false,
                        focus: false,
                    })
                    .then(undefined, (error: unknown) => {
                        logError('Failed to expand project', error);
                    });
            });
        }

        return projectItem;
    }

    private updateProjectContainerCounts(): void {
        const projects = this.model.projects;
        if (projects.status !== 'loaded') {
            this.projectContainerCounts.clear();
            this.projectsPendingExpansion.clear();
            return;
        }

        const currentProjectKeys = new Set<string>();
        for (const project of projects.data) {
            const projectKey = project.composeFileUri.fsPath;
            currentProjectKeys.add(projectKey);

            const containers = this.model.getProjectContainers(project);
            if (containers.status !== 'loaded') {
                this.projectContainerCounts.delete(projectKey);
                this.projectsPendingExpansion.delete(projectKey);
                continue;
            }

            const previousCount = this.projectContainerCounts.get(projectKey);
            const currentCount = containers.data.length;
            this.projectContainerCounts.set(projectKey, currentCount);

            if (previousCount === 0 && currentCount > 0) {
                this.projectsPendingExpansion.add(projectKey);
            } else if (currentCount === 0) {
                this.projectsPendingExpansion.delete(projectKey);
            }
        }

        for (const projectKey of this.projectContainerCounts.keys()) {
            if (!currentProjectKeys.has(projectKey)) {
                this.projectContainerCounts.delete(projectKey);
                this.projectsPendingExpansion.delete(projectKey);
            }
        }
    }

    public dispose(): void {
        this.disposables.dispose();
    }
}
