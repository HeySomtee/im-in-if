import { mock } from "node:test";

// Keep rate-limit assertions in one window even if the host clock crosses a minute.
mock.timers.enable({ apis: ["Date"], now: Date.now() });
