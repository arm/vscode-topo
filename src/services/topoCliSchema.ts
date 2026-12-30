import {
    array,
    enums,
    Infer,
    nonempty,
    number,
    optional,
    string,
    trimmed,
    type,
} from 'superstruct';
import type { DeepReadonly } from '../util/types';

const trimmedStringSchema = trimmed(string());

const projectCompatibilitySchema = trimmed(
    enums(['supported', 'unsupported', 'error']),
);

const checkedRequirementSchema = type({
    condition: trimmedStringSchema,
    description: optional(trimmedStringSchema),
    compatibility: projectCompatibilitySchema,
    error: optional(trimmedStringSchema),
});

export const projectSchema = type({
    name: trimmedStringSchema,
    description: trimmedStringSchema,
    url: trimmedStringSchema,
    ref: trimmedStringSchema,
    compatibility: optional(projectCompatibilitySchema),
    checked_requirements: optional(array(checkedRequirementSchema)),
});

export type ProjectDescription = DeepReadonly<Infer<typeof projectSchema>>;

const healthCheckStatusSchema = trimmed(
    enums(['ok', 'warning', 'error', 'info', 'undetermined']),
);

export type HealthCheckStatus = Infer<typeof healthCheckStatusSchema>;

export const healthCheckFixSchema = type({
    description: trimmedStringSchema,
    command: optional(trimmedStringSchema),
});

export type HealthCheckFix = DeepReadonly<Infer<typeof healthCheckFixSchema>>;

export const healthCheckSchema = type({
    name: trimmedStringSchema,
    location: enums(['host', 'target']),
    status: healthCheckStatusSchema,
    value: trimmedStringSchema,
    fix: optional(healthCheckFixSchema),
});

export type HealthCheck = DeepReadonly<Infer<typeof healthCheckSchema>>;
export type HostHealthCheck = HealthCheck & { readonly location: 'host' };
export type TargetHealthCheck = HealthCheck & { readonly location: 'target' };

export const healthReportSchema = type({
    capabilities: array(
        type({
            name: trimmedStringSchema,
            status: healthCheckStatusSchema,
            fix: optional(healthCheckFixSchema),
            checks: array(healthCheckSchema),
        }),
    ),
});

export type HealthReport = DeepReadonly<Infer<typeof healthReportSchema>>;

const describeCpuSchema = type({
    name: trimmedStringSchema,
    cores: number(),
    features: array(trimmedStringSchema),
});

const describeRemoteprocSchema = type({
    name: trimmedStringSchema,
});

export const targetDescriptionSchema = type({
    cpu: array(describeCpuSchema),
    memory: type({ total_kib: number() }),
    remoteproc: array(describeRemoteprocSchema),
});

export type TargetDescription = DeepReadonly<
    Infer<typeof targetDescriptionSchema>
>;

const topoLogLevelSchema = trimmed(enums(['DEBUG', 'INFO', 'WARN', 'ERROR']));

export type TopoLogLevel = Infer<typeof topoLogLevelSchema>;

export const topoLogEntrySchema = type({
    time: trimmedStringSchema,
    level: topoLogLevelSchema,
    msg: trimmedStringSchema,
});

const containerStateSchema = trimmed(
    enums([
        'created',
        'restarting',
        'running',
        'removing',
        'paused',
        'exited',
        'dead',
    ]),
);

export type ContainerState = Infer<typeof containerStateSchema>;

const psEntrySchema = type({
    id: trimmedStringSchema,
    names: trimmedStringSchema,
    service: nonempty(trimmedStringSchema),
    image: trimmedStringSchema,
    status: trimmedStringSchema,
    state: containerStateSchema,
    processingDomain: trimmedStringSchema,
    address: trimmedStringSchema,
});

export type PsEntry = DeepReadonly<Infer<typeof psEntrySchema>>;

export const psSchema = type({
    containers: array(psEntrySchema),
});

export type PsOutput = DeepReadonly<Infer<typeof psSchema>>;
