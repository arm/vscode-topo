import type { Disposable } from 'vscode';
import type { TelemetryClient } from './telemetryClient';

export class Telemetry implements Disposable {
    constructor(private readonly client?: TelemetryClient) {}

    public trackActivation<T>(activate: () => Promise<T>): Promise<T> {
        if (this.client) {
            return this.client.track('activate', activate);
        }
        return activate();
    }

    public async dispose(): Promise<void> {
        await this.client?.dispose();
    }
}
