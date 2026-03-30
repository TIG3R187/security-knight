import { parseFail2BanLine } from "../parsers.js";

export const fail2banSensor = {
  id: "fail2ban",
  source: "fail2ban",
  envPathKey: "FAIL2BAN_LOG_PATH",
  defaultPath: "/var/log/fail2ban.log",
  defaultEnabled: true,
  parseLine: parseFail2BanLine
};
