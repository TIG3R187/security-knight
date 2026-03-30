import { authlogSensor } from "./authlog.js";
import { fail2banSensor } from "./fail2ban.js";
import { nginxSensor } from "./nginx.js";
import { syslogSensor } from "./syslog.js";

export const sensorRegistry = [nginxSensor, fail2banSensor, authlogSensor, syslogSensor];
const sensorMap = new Map(sensorRegistry.map((sensor) => [sensor.id, sensor]));

const defaultEnabledSensors = sensorRegistry
  .filter((sensor) => sensor.defaultEnabled)
  .map((sensor) => sensor.id);

export function parseEnabledSensors(rawValue) {
  const value =
    rawValue && rawValue.trim().length > 0 ? rawValue : defaultEnabledSensors.join(",");

  return [...new Set(value.split(",").map((entry) => entry.trim()).filter(Boolean))];
}

export function buildSensorRuntimeConfig(env = process.env) {
  const enabledSensorIds = parseEnabledSensors(env.ENABLED_SENSORS);
  const sensors = [];
  const unknownSensorIds = [];

  for (const sensorId of enabledSensorIds) {
    const sensor = sensorMap.get(sensorId);

    if (!sensor) {
      unknownSensorIds.push(sensorId);
      continue;
    }

    sensors.push({
      ...sensor,
      filePath: env[sensor.envPathKey] || sensor.defaultPath
    });
  }

  return {
    sensors,
    unknownSensorIds
  };
}
