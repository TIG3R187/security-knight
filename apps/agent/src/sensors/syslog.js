import { parseSyslogLine } from "../parsers.js";

export const syslogSensor = {
  id: "syslog",
  source: "syslog",
  envPathKey: "SYSLOG_PATH",
  defaultPath: "/var/log/syslog",
  defaultEnabled: false,
  parseLine: parseSyslogLine
};
