import { parseAuthLogLine } from "../parsers.js";

export const authlogSensor = {
  id: "authlog",
  source: "authlog",
  envPathKey: "AUTH_LOG_PATH",
  defaultPath: "/var/log/auth.log",
  defaultEnabled: false,
  parseLine: parseAuthLogLine
};
