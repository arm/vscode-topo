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
    private readonly projectsEligibleForExpansion = new Set<string>();
    private readonly treeView: vscode.TreeView<vscode.TreeItem>;

    private _onDidChangeTreeData = new vscode.EventEmitter<undefined>();
    public readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    constructor(private readonly model: ProjectModel) {
        this.treeView = vscode.window.createTreeView(ProjectsTreeView.viewId, {
            treeDataProvider: this,
            showCollapseAll: false,
        });
        syncProjectCountContext(this.model.projects);
        this.updateProjectsEligibleForExpansion();

        this.disposables.collect(
            this.treeView,
            this._onDidChangeTreeData,
            this.model.onProjectsChanged(() => {
                syncProjectCountContext(this.model.projects);
                this.updateProjectsEligibleForExpansion();
                this._onDidChangeTreeData.fire(undefined);
            }),
            this.model.onProjectContainersChanged(() => {
                this.updateProjectsEligibleForExpansion();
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
            containers.status === 'loaded' &&
            containers.data.length > 0 &&
            this.projectsEligibleForExpansion.delete(
                project.composeFileUri.fsPath,
            )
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

    private updateProjectsEligibleForExpansion(): void {
        const projects = this.model.projects;
        if (projects.status !== 'loaded') {
            this.projectsEligibleForExpansion.clear();
            return;
        }

        const previouslyEligibleProjects = new Set(
            this.projectsEligibleForExpansion,
        );
        this.projectsEligibleForExpansion.clear();

        for (const project of projects.data) {
            const containers = this.model.getProjectContainers(project);
            if (containers.status !== 'loaded') {
                continue;
            }

            const projectKey = project.composeFileUri.fsPath;
            if (
                containers.data.length === 0 ||
                previouslyEligibleProjects.has(projectKey)
            ) {
                this.projectsEligibleForExpansion.add(projectKey);
            }
        }
    }

    public dispose(): void {
        this.disposables.dispose();
    }
}
