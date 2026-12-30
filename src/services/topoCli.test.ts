import * as path from 'node:path';
import * as vscode from 'vscode';
import { TopoCli, parseWrappedError, parseTopoLogEntries } from './topoCli';
import * as manifest from '../manifest';
import { WrappedError } from '../errors/wrappedError';
import {
    HealthReport,
    PsOutput,
    ProjectDescription,
    TargetDescription,
} from './topoCliSchema';
import { execFile } from '../util/exec';
import type { Mock } from 'vitest';
import { mock } from 'vitest-mock-extended';
import { Config } from './config';

vi.mock('../util/exec', () => ({
    execFile: vi.fn(),
}));

const execFileMock: Mock = vi.mocked(execFile);
const defaultExecOptions = {
    encoding: 'utf8',
    env: { TOPO_DISABLE_SELF_UPGRADE: '1' },
    windowsHide: true,
};

function errorWithStderr(stderr: string): Error & { stderr: string } {
    return Object.assign(new Error('Command failed'), { stderr });
}

describe('TopoCli', () => {
    const ext = '/fake/ext';
    const env = {
        prepend: vi.fn(),
        replace: vi.fn(),
        clear: vi.fn(),
    } as unknown as vscode.EnvironmentVariableCollection;
    let topoCli: TopoCli;
    const config = mock<Config>();

    beforeAll(() => {
        const origPlatform = process.platform;
        const origEnv = process.env;
        Object.defineProperty(process, 'platform', { value: 'linux' });
        process.env = {};

        return () => {
            Object.defineProperty(process, 'platform', {
                value: origPlatform,
            });
            process.env = origEnv;
        };
    });

    beforeEach(() => {
        vi.resetAllMocks();
        config.getContainerEngineSetting.mockReturnValue('docker');
        topoCli = new TopoCli(ext, env, config);
    });

    it('getBinaryPath builds correct path', () => {
        expect(topoCli.getBinaryPath()).toBe(
            path.join(ext, 'resources', manifest.TOPO_CLI),
        );
    });

    it('configures the terminal environment on activation', () => {
        topoCli.activate();

        expect(env.prepend).toHaveBeenCalledWith(
            'PATH',
            path.join(ext, 'resources') + ':',
        );
        expect(env.replace).toHaveBeenCalledWith(
            'TOPO_DISABLE_SELF_UPGRADE',
            '1',
        );
        expect(env.replace).not.toHaveBeenCalledWith(
            'TOPO_ENGINE',
            expect.anything(),
        );
    });

    it('preserves explicit engine arguments', () => {
        const separateArgs = ['--engine', 'podman'];
        const joinedArgs = ['--engine=podman', '--', 'web'];

        expect(
            topoCli.withDefaultContainerEngine('deploy', separateArgs),
        ).toEqual(separateArgs);
        expect(topoCli.withDefaultContainerEngine('logs', joinedArgs)).toEqual(
            joinedArgs,
        );
    });

    it('getVersion parses stdout from version', async () => {
        execFileMock.mockResolvedValue({
            stdout: 'topo version 1.2.3 (commit: abcd)\n',
            stderr: '',
        });

        const version = await topoCli.getVersion();

        expect(execFileMock).toHaveBeenCalledWith(
            path.join(ext, 'resources', manifest.TOPO_CLI),
            ['--version'],
            defaultExecOptions,
        );
        expect(version).toEqual({
            version: '1.2.3',
            commit: 'abcd',
        });
    });

    it('listProjects returns the catalog even when a project requirement fails to evaluate', async () => {
        const list: ProjectDescription[] = [
            {
                name: 'p',
                url: 'u',
                description: 'project description',
                ref: 'r',
                compatibility: 'supported',
            },
            {
                name: 'project with a requirement error',
                url: 'https://example.com/project',
                description: 'Project with a target requirement',
                ref: 'main',
                compatibility: 'error',
            },
        ];
        execFileMock.mockResolvedValue({
            stdout: JSON.stringify(list),
            stderr: '',
        });

        await expect(topoCli.listProjects('me@example.com')).resolves.toEqual(
            list,
        );
        expect(execFileMock).toHaveBeenCalledWith(
            path.join(ext, 'resources', manifest.TOPO_CLI),
            ['projects', '-o', 'json', '--target', 'me@example.com'],
            defaultExecOptions,
        );
    });

    it('listProjects trims surrounding whitespace from project fields', async () => {
        const requirement = {
            condition: '{{ "sve" in target.cpu[0].features }}',
            compatibility: 'unsupported',
        };
        execFileMock.mockResolvedValue({
            stdout: JSON.stringify([
                {
                    name: ' project ',
                    url: 'https://example.com/project',
                    description: 'Project description',
                    ref: ' main ',
                    compatibility: ' unsupported ',
                    checked_requirements: [
                        { ...requirement, description: ' SVE support ' },
                    ],
                },
            ]),
            stderr: '',
        });

        const [project] = await topoCli.listProjects();

        expect(project).toMatchObject({
            name: 'project',
            ref: 'main',
            compatibility: 'unsupported',
            checked_requirements: [
                { ...requirement, description: 'SVE support' },
            ],
        });
    });

    it('listProjects omits --target when no ssh target is provided', async () => {
        const list: ProjectDescription[] = [
            {
                name: 'p',
                url: 'u',
                description: 'project description',
                ref: 'r',
            },
        ];
        execFileMock.mockResolvedValue({
            stdout: JSON.stringify(list),
            stderr: '',
        });

        await expect(topoCli.listProjects()).resolves.toEqual(list);
        expect(execFileMock).toHaveBeenCalledWith(
            path.join(ext, 'resources', manifest.TOPO_CLI),
            ['projects', '-o', 'json'],
            defaultExecOptions,
        );
    });

    it('listProjects throws error on invalid JSON output', async () => {
        execFileMock.mockResolvedValue({ stdout: 'invalid json', stderr: '' });

        await expect(topoCli.listProjects('me@example.com')).rejects.toThrow(
            'Failed to parse project catalog JSON:',
        );
    });

    it('listProjects throws WrappedError when stderr contains structured log entries', async () => {
        const stderrOutput = [
            '{"time":"2026-04-16T15:14:48Z","level":"ERROR","msg":"collecting CPU info: \\"lscpu\\" not found"}',
            '{"time":"2026-04-16T15:14:49Z","level":"ERROR","msg":"connection lost"}',
        ].join('\n');
        const execError = errorWithStderr(stderrOutput);
        execFileMock.mockRejectedValue(execError);
        const expectedError = new WrappedError(
            'CLI',
            'collecting CPU info: "lscpu" not found; connection lost',
            [
                {
                    level: 'ERROR',
                    msg: 'collecting CPU info: "lscpu" not found',
                },
                { level: 'ERROR', msg: 'connection lost' },
            ],
            { cause: execError },
        );

        await expect(topoCli.listProjects('me@example.com')).rejects.toThrow(
            expectedError,
        );
    });

    it('listProjects rethrows original error when stderr has no structured log entries', async () => {
        const execError = errorWithStderr('plain error text');
        execFileMock.mockRejectedValue(execError);

        await expect(topoCli.listProjects()).rejects.toBe(execError);
    });

    it('listProjects rethrows original error when stderr contains only non-ERROR log entries', async () => {
        const stderrOutput =
            '{"time":"2026-04-16T15:00:00Z","level":"INFO","msg":"starting up"}';
        const execError = errorWithStderr(stderrOutput);
        execFileMock.mockRejectedValue(execError);

        await expect(topoCli.listProjects()).rejects.toBe(execError);
    });

    it('listProjects throws WrappedError with only ERROR messages when stderr has mixed log levels', async () => {
        const stderrOutput = [
            '{"time":"2026-04-16T15:00:00Z","level":"INFO","msg":"starting up"}',
            '{"time":"2026-04-16T15:00:01Z","level":"ERROR","msg":"disk full"}',
            '{"time":"2026-04-16T15:00:02Z","level":"WARN","msg":"retrying"}',
        ].join('\n');
        const execError = errorWithStderr(stderrOutput);
        execFileMock.mockRejectedValue(execError);
        const expectedError = new WrappedError('CLI', 'disk full', [
            { level: 'INFO', msg: 'starting up' },
            { level: 'ERROR', msg: 'disk full' },
            { level: 'WARN', msg: 'retrying' },
        ]);

        await expect(topoCli.listProjects()).rejects.toThrow(expectedError);
    });

    it('describe resolves parsed JSON and runs topo describe with JSON output', async () => {
        const description: TargetDescription = {
            cpu: [{ name: 'Cortex-A55', cores: 2, features: ['fp'] }],
            memory: { total_kib: 123456 },
            remoteproc: [{ name: 'imx-rproc' }],
        };
        execFileMock.mockResolvedValue({
            stdout: JSON.stringify(description),
            stderr: '',
        });

        const target = 'user@topo.local';

        await expect(topoCli.describe(target)).resolves.toEqual(description);

        expect(execFileMock).toHaveBeenCalledWith(
            topoCli.getBinaryPath(),
            ['describe', '--target', target, '-o', 'json'],
            defaultExecOptions,
        );
    });

    it('describe rejects when topo describe fails', async () => {
        execFileMock.mockRejectedValue(new Error('fail'));

        await expect(topoCli.describe('user@topo.local')).rejects.toThrow(
            'fail',
        );
    });

    it('describe rejects when topo describe returns invalid JSON', async () => {
        execFileMock.mockResolvedValue({ stdout: 'not json', stderr: '' });

        await expect(topoCli.describe('user@topo.local')).rejects.toThrow(
            'Failed to parse target description JSON:',
        );
    });

    it('describe rejects a non-string remote processor name', async () => {
        execFileMock.mockResolvedValue({
            stdout: JSON.stringify({
                cpu: [],
                memory: { total_kib: 123456 },
                remoteproc: [{ name: 1 }],
            }),
            stderr: '',
        });

        await expect(topoCli.describe('user@topo.local')).rejects.toThrow(
            'Invalid target description JSON:',
        );
    });

    it('ps parses JSON output and runs topo ps in the project directory', async () => {
        config.getContainerEngineSetting.mockReturnValue('podman');
        const output: PsOutput = {
            containers: [
                {
                    id: '5c5f2d9b4a8f',
                    names: 'demo-linux-1',
                    service: 'linux',
                    image: 'ghcr.io/arm/topo-demo:latest',
                    status: 'Up 2 minutes',
                    state: 'running',
                    processingDomain: manifest.PRIMARY_PROCESSING_DOMAIN,
                    address: '192.0.2.10',
                },
                {
                    id: '7a56e7a56f01',
                    names: 'demo-rproc-1',
                    service: 'rproc',
                    image: 'ghcr.io/arm/topo-rproc:latest',
                    status: 'Exited (0) 1 minute ago',
                    state: 'exited',
                    processingDomain: 'imx-rproc',
                    address: '',
                },
            ],
        };
        execFileMock.mockResolvedValue({
            stdout: JSON.stringify(output),
            stderr: '',
        });

        const target = 'user@topo.local';
        const projectPath = path.normalize('/fake/workspace/demo');
        const composeFilePath = path.join(projectPath, 'compose.yaml');

        await expect(topoCli.ps(target, composeFilePath)).resolves.toEqual(
            output,
        );
        expect(execFileMock).toHaveBeenCalledWith(
            topoCli.getBinaryPath(),
            [
                'ps',
                '-a',
                '--file',
                'compose.yaml',
                '--target',
                target,
                '-o',
                'json',
                '--engine',
                'podman',
            ],
            { ...defaultExecOptions, cwd: projectPath },
        );
    });

    it('ps rejects when topo ps fails', async () => {
        execFileMock.mockRejectedValue(new Error('fail'));

        await expect(
            topoCli.ps('hostname', '/fake/project/compose.yaml'),
        ).rejects.toThrow('fail');
    });

    it('ps rejects compose.yml without invoking topo', async () => {
        await expect(
            topoCli.ps('hostname', '/fake/project/compose.yml'),
        ).rejects.toThrow(
            'Unsupported compose file "compose.yml". Only compose.yaml is supported.',
        );
        expect(execFileMock).not.toHaveBeenCalled();
    });

    it('ps rejects when JSON output is invalid', async () => {
        execFileMock.mockResolvedValue({ stdout: 'invalid json', stderr: '' });

        await expect(
            topoCli.ps('hostname', '/fake/project/compose.yaml'),
        ).rejects.toThrow('Failed to parse container status JSON:');
    });

    it.each([
        { state: 'unknown', service: 'linux' },
        { state: 'running', service: '' },
        { state: 'running', service: '   ' },
    ])('ps rejects invalid container fields: %j', async (fields) => {
        const output = {
            containers: [
                {
                    id: '5c5f2d9b4a8f',
                    names: 'demo-linux-1',
                    image: 'ghcr.io/arm/topo-demo:latest',
                    status: 'Up 2 minutes',
                    processingDomain: manifest.PRIMARY_PROCESSING_DOMAIN,
                    address: '192.0.2.10',
                    ...fields,
                },
            ],
        };
        execFileMock.mockResolvedValue({
            stdout: JSON.stringify(output),
            stderr: '',
        });

        await expect(
            topoCli.ps('hostname', '/fake/project/compose.yaml'),
        ).rejects.toThrow('Invalid container status JSON:');
    });

    it('health parses JSON output', async () => {
        const want: HealthReport = {
            capabilities: [
                {
                    name: 'Deployment',
                    status: 'undetermined',
                    fix: { description: 'Check target setup' },
                    checks: [
                        {
                            name: 'Docker CLI',
                            location: 'host',
                            status: 'ok',
                            value: 'installed',
                        },
                        {
                            name: 'Connectivity',
                            location: 'target',
                            status: 'ok',
                            value: 'connected',
                        },
                        {
                            name: 'Processing Domain Driver (remoteproc)',
                            location: 'target',
                            status: 'undetermined',
                            value: 'not checked: prerequisite failed',
                        },
                    ],
                },
                { name: 'Project management', status: 'ok', checks: [] },
            ],
        };
        execFileMock.mockResolvedValue({
            stdout: JSON.stringify(want),
            stderr: '',
        });

        await expect(topoCli.health('hostname')).resolves.toEqual(want);
        expect(execFileMock).toHaveBeenCalledTimes(1);
        expect(execFileMock).toHaveBeenCalledWith(
            topoCli.getBinaryPath(),
            [
                'health',
                '-o',
                'json',
                '--target',
                'hostname',
                '--engine',
                'docker',
            ],
            defaultExecOptions,
        );
    });

    it('hostHealth omits --target', async () => {
        execFileMock.mockResolvedValue({
            stdout: JSON.stringify({ capabilities: [] }),
            stderr: '',
        });

        await topoCli.hostHealth();

        expect(execFileMock).toHaveBeenCalledTimes(1);
        expect(execFileMock).toHaveBeenCalledWith(
            topoCli.getBinaryPath(),
            ['health', '-o', 'json', '--engine', 'docker'],
            defaultExecOptions,
        );
    });

    it('assertVersion does not throw when versions match', async () => {
        execFileMock.mockResolvedValue({
            stdout: 'topo version 1.2.3 (commit: abcd)\n',
            stderr: '',
        });

        await expect(topoCli.assertVersion('1.2.3')).resolves.toBeUndefined();
    });

    it('assertVersion throws when versions mismatch', async () => {
        execFileMock.mockResolvedValue({
            stdout: 'topo version 1.2.3 (commit: abcd)\n',
            stderr: '',
        });

        await expect(topoCli.assertVersion('2.0.0')).rejects.toThrow(
            'version mismatch: found=1.2.3 expected=2.0.0',
        );
    });

    it('health throws error when JSON output is invalid', async () => {
        execFileMock.mockResolvedValue({ stdout: 'invalid json', stderr: '' });

        await expect(topoCli.health('hostname')).rejects.toThrow(
            'Failed to parse target health report JSON:',
        );
    });

    describe('getBinaryPath on Windows', () => {
        const topoCliPath = path.join(
            ext,
            'resources',
            manifest.TOPO_CLI_WINDOWS,
        );
        beforeAll(() => {
            const origPlatform = process.platform;
            Object.defineProperty(process, 'platform', { value: 'win32' });

            return () => {
                Object.defineProperty(process, 'platform', {
                    value: origPlatform,
                });
            };
        });

        it('always returns the .exe variant on win32', () => {
            expect(topoCli.getBinaryPath()).toBe(topoCliPath);
        });
    });
});

describe('parseWrappedError', () => {
    it('returns error with parsed entries when stderr contains structured logs', () => {
        const stderr = [
            '{"time":"2026-04-16T15:14:48Z","level":"ERROR","msg":"lscpu not found"}',
            '{"time":"2026-04-16T15:14:49Z","level":"ERROR","msg":"connection lost"}',
        ].join('\n');
        const original = errorWithStderr(stderr);

        const result = parseWrappedError(original);

        expect(result).toBeInstanceOf(WrappedError);
        expect(result).toStrictEqual(
            new WrappedError('CLI', 'lscpu not found; connection lost', [
                { level: 'ERROR', msg: 'lscpu not found' },
                { level: 'ERROR', msg: 'connection lost' },
            ]),
        );
        expect(result!.cause).toBe(original);
    });

    it('returns error with only ERROR messages when stderr has mixed levels', () => {
        const stderr = [
            '{"time":"2026-04-16T15:00:00Z","level":"INFO","msg":"starting up"}',
            '{"time":"2026-04-16T15:00:01Z","level":"ERROR","msg":"disk full"}',
            '{"time":"2026-04-16T15:00:02Z","level":"WARN","msg":"retrying"}',
        ].join('\n');
        const original = errorWithStderr(stderr);

        const result = parseWrappedError(original);

        expect(result).toBeInstanceOf(WrappedError);
        expect(result).toStrictEqual(
            new WrappedError('CLI', 'disk full', [
                { level: 'INFO', msg: 'starting up' },
                { level: 'ERROR', msg: 'disk full' },
                { level: 'WARN', msg: 'retrying' },
            ]),
        );
    });

    it('returns undefined when stderr has only non-ERROR entries', () => {
        const stderr =
            '{"time":"2026-04-16T15:00:00Z","level":"INFO","msg":"starting up"}';
        const original = errorWithStderr(stderr);

        expect(parseWrappedError(original)).toBeUndefined();
    });

    it('returns undefined when stderr has no structured logs', () => {
        const original = errorWithStderr('plain error text');

        expect(parseWrappedError(original)).toBeUndefined();
    });

    it('returns undefined for plain error message', () => {
        expect(parseWrappedError(new Error('some message'))).toBeUndefined();
    });

    it('returns undefined for non-Error values', () => {
        expect(parseWrappedError('string error')).toBeUndefined();
    });
});

describe('parseTopoLogEntries', () => {
    it('parses a single structured log line', () => {
        const input =
            '{"time":"2026-04-16T15:14:48.476234895+01:00","level":"ERROR","msg":"collecting CPU info: \\"lscpu\\" not found on remote target\'s $PATH"}';

        const entries = parseTopoLogEntries(input);

        expect(entries).toEqual([
            {
                level: 'ERROR',
                msg: 'collecting CPU info: "lscpu" not found on remote target\'s $PATH',
            },
        ]);
    });

    it('trims surrounding whitespace from structured log fields', () => {
        const input =
            '{"time":" 2026-04-16T15:14:48Z ","level":" ERROR ","msg":" disk full "}';

        const entries = parseTopoLogEntries(input);

        expect(entries).toEqual([{ level: 'ERROR', msg: 'disk full' }]);
    });

    it('parses multiple structured log lines', () => {
        const input = [
            '{"time":"2026-04-16T15:00:00Z","level":"INFO","msg":"starting"}',
            '{"time":"2026-04-16T15:00:01Z","level":"ERROR","msg":"disk full"}',
            '{"time":"2026-04-16T15:00:02Z","level":"ERROR","msg":"aborting"}',
        ].join('\n');

        const entries = parseTopoLogEntries(input);

        expect(entries).toEqual([
            { level: 'INFO', msg: 'starting' },
            { level: 'ERROR', msg: 'disk full' },
            { level: 'ERROR', msg: 'aborting' },
        ]);
    });

    it('skips non-JSON lines', () => {
        const input = [
            'some plain text',
            '{"time":"2026-04-16T15:00:00Z","level":"ERROR","msg":"real error"}',
            'another plain line',
        ].join('\n');

        const entries = parseTopoLogEntries(input);

        expect(entries).toEqual([
            {
                level: 'ERROR',
                msg: 'real error',
            },
        ]);
    });

    it('skips JSON objects missing required fields', () => {
        const input = [
            '{"time":"2026-04-16T15:00:00Z","level":"ERROR"}',
            '{"time":"2026-04-16T15:00:00Z","msg":"no level"}',
            '{"level":"ERROR","msg":"no time"}',
            '{"unrelated":"json"}',
        ].join('\n');

        const entries = parseTopoLogEntries(input);

        expect(entries).toEqual([]);
    });

    it('skips entries where fields are not strings', () => {
        const input = '{"time":123,"level":"ERROR","msg":"bad time"}';

        const entries = parseTopoLogEntries(input);

        expect(entries).toEqual([]);
    });

    it('returns empty array for empty input', () => {
        expect(parseTopoLogEntries('')).toEqual([]);
    });

    it('returns empty array for whitespace-only input', () => {
        expect(parseTopoLogEntries('  \n  \n  ')).toEqual([]);
    });

    it('ignores extra fields in log entries', () => {
        const input =
            '{"time":"2026-04-16T15:00:00Z","level":"ERROR","msg":"fail","extra":"data"}';

        const entries = parseTopoLogEntries(input);

        expect(entries).toEqual([{ level: 'ERROR', msg: 'fail' }]);
    });
});
