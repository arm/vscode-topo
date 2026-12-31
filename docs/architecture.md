# Codebase Architecture

As a VS Code extension, interaction enters through [commands](https://code.visualstudio.com/api/extension-guides/command), [tasks](https://code.visualstudio.com/docs/debugtest/tasks), and scheduled jobs. Our responsibility is to handle those entry points from the user, their agent(s), other parts of the extension or VS Code itself and do something useful.

There are two primary types of command - ones that need to directly update the UI by querying the outside world, and those that are side-effect only that are mostly designed to surface useful operations the user may want to perform in VS Code. The former type of commands are handled by **controllers**, while the latter are handled by **actions**. Shared, multi-step application use cases can be delegated to **operations**. Controllers, actions and operations can call **services** to talk to external systems.

Register all VS Code commands in [`src/commands.ts`](../src/commands.ts). The registry maps command IDs to action and controller handlers. Other components may invoke commands through `vscode.commands.executeCommand`. Scheduled jobs can call handlers directly, as the periodic target health refresh does.

```mermaid
flowchart LR
    vscode["VS Code Commands<br/>(user/app/agent)"] --> router["Command Router<br/>(commands.ts)"]
    task["VS Code Tasks<br/>(user/app/agent)"] --> service
    scheduled["Scheduled jobs<br/>(automatic refreshes)"] --> controller

    router --> controller["Controller"]
    router --> action["Action"]

    controller --> service["Service<br/>(e.g. TopoCli)"]
    action --> service
    action --> operation
    operation --> service
    service <--> outsideWorld["External systems<br/>(e.g. CLI)"]

    controller -->|Mutates| model["Model"]
    model -->|Read by| view["View"]
    model -->|Read by| action

    action --> command["Invoke more<br/>VS Code commands"]
    view --> command
```

## Actions

Actions are standalone operations that users may want to perform that we surface as commands. Commands can be invoked by a variety of means including the command palette, tree view buttons, agents or custom task definitions.

The important distinction for us is that actions are command handlers that do not need to directly update the state of UI. This means they're usually side-effect-like operations like launching terminals or displaying the output of a given topo command in an editor tab. However, they can invoke other commands which may mutate the UI if required.

## Tasks

Tasks are declarative entry points for repeatable operations. They run independently of the command router and must not depend on actions, controllers, models or views.

Tasks must receive their inputs explicitly through the task definition and must not infer missing inputs from current or persisted UI state. Users may explicitly provide dynamic inputs through VS Code variables, including command variables.

## Operations

Operations coordinate application use cases that are shared by multiple entry points or have enough sequencing to benefit from a dedicated abstraction. They own sequencing, cancellation points, validation and error translation, using utilities for common behaviour and services for external-system access.

Operations must not depend on actions, controllers, models or views. Callers supply any application state an operation needs.

Operations do not register commands or wrap external systems. Simple behaviour used by only one command should generally remain in its action.

## Services

Services wrap external systems such as the Topo CLI and handle persistence. Controllers, actions, operations and tasks can call services. Services must not depend on actions, controllers, models or views. They must not mutate models, render views or register commands.

## MVC

MVC; model, view controller is a common pattern for UI applications and the approach we take in this extension to manipulate the UI. The intention behind moving to an MVC architecture is to keep data flowing strictly in one direction, making the application easier to reason about and change. Each component, as well as full concrete example of how they interact with eachother, is described below.

### Models

Models hold state and emit events when that state changes. Only controllers may mutate models. Each controller should have mutable access only to the models it owns.

### Views

Views take a reference to a model (or models) and render them to the UI in some way. As a VS Code extension, this boils down to working with various vscode APIs to do things like construct status bar items or building tree views in the sidebar that visualize the state of our models.

Views subscribe to the events emitted by models to trigger re-renders and can optionally render data from multiple models if required.

Some views may need to invoke mutations of the model as a result of user interaction. VS Code mostly handles this via [commands](https://code.visualstudio.com/api/extension-guides/command) (discussed more below). While commands should be favoured for controller invocations to keep a consistent API surface, rarely, commands may not be applicable for a given UI. For example, if you create a webview containing a list of targets where clicking on one selects it (don't do this). In this case it's acceptable to pass a reference to the relevant controller to the view and perform the mutation there. Do not use the result of the mutation, wait for the model get updated and trigger a re-render.

### Controllers

Controllers are the top-level orchestrators for UI state. They call services to query or mutate the outside world and convert the result into domain objects that can be passed to models.

Our UIs need to render these domain objects in three distinct states:

- Loading - with a placeholder (note: the placeholder is often the previously loaded data to avoid visual jitter)
- Loaded - with the freshly loaded domain object
- Error - with some data related to the error to render

Since the controller owns the async orchestration around service calls, managing error and loading states is solely its responsibility. Furthermore, it's a good idea to only mutate each model from one controller to make async orchestration easier by virtue of centralization of control.
