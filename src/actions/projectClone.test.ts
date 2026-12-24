import * as vscode from 'vscode';
import { mock } from 'vitest-mock-extended';
import { ProjectClone } from './projectClone';
import { TopoCli } from '../services/topoCli';
import { TargetModel } from '../models/targetModel';
import { WrappedError, type WrappedErrorLog } from '../errors/wrappedError';
import { showAndLogError } from '../util/showAndLog';
import {
    promptForLocalCloneSource,
    promptForRemoteCloneSource,
} from '../util/projectClone';
import { ProjectCloner } from '../operations/projectCloner';
import type { CloneSource } from '../util/cloneSource';

vi.mock('../util/showAndLog');
vi.mock('../util/projectClone');

const promptForLocalCloneSourceMock = vi.mocked(promptForLocalCloneSource);
const promptForRemoteCloneSourceMock = vi.mocked(promptForRemoteCloneSource);

const target = 'user@board';
const localSource: CloneSource = { type: 'dir', path: '/path/to/source' };
const remoteSource: CloneSource = {
    type: 'git',
    url: 'https://example.com/virtual-bittermelon-peeler.git',
};

function selectQuickPickItem(label: string): void {
    vi.mocked(vscode.window.showQuickPick).mockImplementationOnce(
        async (items) => {
            const resolvedItems = await items;
            const selectedItem = resolvedItems.find(
                (item) => item.label === label,
            );
            if (!selectedItem) {
                throw new Error(`Missing clone method: ${label}`);
            }
            return selectedItem;
        },
    );
}

describe('ProjectClone action', () => {
    let projectClone: ProjectClone;
    let targetModel: TargetModel;
    const topoCli = mock<TopoCli>();
    const projectCloner = mock<ProjectCloner>();

    beforeEach(() => {
        vi.resetAllMocks();
        targetModel = new TargetModel();
        projectClone = new ProjectClone(topoCli, targetModel, projectCloner);
    });

    describe('cloneCommandHandler', () => {
        it('returns early when no clone method is selected', async () => {
            vi.mocked(vscode.window.showQuickPick).mockResolvedValueOnce(
                undefined,
            );

            await projectClone.cloneCommandHandler();

            expect(vscode.window.showQuickPick).toHaveBeenCalledWith(
                [
                    expect.objectContaining({
                        label: 'Remote Project',
                    }),
                    expect.objectContaining({
                        label: 'Local Project',
                    }),
                ],
                { placeHolder: 'Select a clone method' },
            );
            expect(projectCloner.clone).not.toHaveBeenCalled();
        });

        it('clones a remote project without a selected target', async () => {
            selectQuickPickItem('Remote Project');
            promptForRemoteCloneSourceMock.mockResolvedValueOnce(remoteSource);

            await projectClone.cloneCommandHandler();

            expect(projectCloner.clone).toHaveBeenCalledWith(
                remoteSource,
                undefined,
            );
        });

        it('clones a local project without a selected target', async () => {
            selectQuickPickItem('Local Project');
            promptForLocalCloneSourceMock.mockResolvedValueOnce(localSource);

            await projectClone.cloneCommandHandler();

            expect(projectCloner.clone).toHaveBeenCalledWith(
                localSource,
                undefined,
            );
        });
    });

    describe('remoteCloneCommandHandler', () => {
        it('returns early when no remote source is selected', async () => {
            promptForRemoteCloneSourceMock.mockResolvedValueOnce(undefined);

            await projectClone.remoteCloneCommandHandler();

            expect(projectCloner.clone).not.toHaveBeenCalled();
        });

        it('uses the selected target for catalog lookup and cloning', async () => {
            targetModel.setSelected(target);
            promptForRemoteCloneSourceMock.mockResolvedValueOnce(remoteSource);

            await projectClone.remoteCloneCommandHandler();

            expect(promptForRemoteCloneSourceMock).toHaveBeenCalledWith(
                topoCli,
                target,
            );
            expect(projectCloner.clone).toHaveBeenCalledWith(
                remoteSource,
                target,
            );
        });
    });

    describe('localCloneCommandHandler', () => {
        it('returns early when no folder is selected', async () => {
            promptForLocalCloneSourceMock.mockResolvedValueOnce(undefined);

            await projectClone.localCloneCommandHandler();

            expect(projectCloner.clone).not.toHaveBeenCalled();
        });

        it('clones the local folder for the selected target', async () => {
            targetModel.setSelected(target);
            promptForLocalCloneSourceMock.mockResolvedValueOnce(localSource);

            await projectClone.localCloneCommandHandler();

            expect(projectCloner.clone).toHaveBeenCalledWith(
                localSource,
                target,
            );
        });
    });

    describe('clone error handling', () => {
        it('shows clone errors instead of throwing them', async () => {
            const error = new WrappedError('CLONE', 'task fail');
            promptForRemoteCloneSourceMock.mockResolvedValueOnce(remoteSource);
            projectCloner.clone.mockRejectedValueOnce(error);

            await projectClone.remoteCloneCommandHandler();

            expect(showAndLogError).toHaveBeenCalledWith(
                'Failed to clone project',
                error,
            );
        });

        it('shows CLI errors from project lookup instead of throwing them, preserving log entries', async () => {
            const logs: readonly WrappedErrorLog[] = [
                { level: 'ERROR', msg: 'lscpu not found' },
            ];
            const error = new WrappedError('CLI', 'boom', logs);
            promptForRemoteCloneSourceMock.mockRejectedValueOnce(error);

            await projectClone.remoteCloneCommandHandler();

            expect(showAndLogError).toHaveBeenCalledWith(
                'Failed to clone project',
                expect.objectContaining({ code: 'CLI', logs }),
            );
        });

        it('propagates unrelated errors', async () => {
            const error = new Error('unexpected fail');
            promptForLocalCloneSourceMock.mockRejectedValueOnce(error);

            await expect(
                projectClone.localCloneCommandHandler(),
            ).rejects.toThrow(error);

            expect(showAndLogError).not.toHaveBeenCalled();
        });
    });
});
