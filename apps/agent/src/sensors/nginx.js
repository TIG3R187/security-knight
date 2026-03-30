import { parseNginxAccessLine } from "../parsers.js";

export const nginxSensor = {
  id: "nginx",
  source: "nginx",
  envPathKey: "NGINX_LOG_PATH",
  defaultPath: "/var/log/nginx/access.log",
  defaultEnabled: true,
  parseLine: parseNginxAccessLine
};
