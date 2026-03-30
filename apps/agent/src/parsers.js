const MONTHS = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11
};

function parseNginxTimestamp(rawTimestamp) {
  const match = rawTimestamp.match(
    /^(?<day>\d{2})\/(?<month>[A-Z][a-z]{2})\/(?<year>\d{4}):(?<hour>\d{2}):(?<minute>\d{2}):(?<second>\d{2}) (?<offset>[+-]\d{4})$/
  );

  if (!match?.groups) {
    return new Date().toISOString();
  }

  const { day, month, year, hour, minute, second, offset } = match.groups;
  const monthIndex = MONTHS[month];
  const offsetHours = Number.parseInt(offset.slice(0, 3), 10);
  const offsetMinutes = Number.parseInt(offset.slice(3), 10);
  const totalOffsetMinutes = offsetHours * 60 + Math.sign(offsetHours || 1) * offsetMinutes;

  const utcMillis =
    Date.UTC(Number(year), monthIndex, Number(day), Number(hour), Number(minute), Number(second)) -
    totalOffsetMinutes * 60_000;

  return new Date(utcMillis).toISOString();
}

function parseSyslogStyleTimestamp(rawTimestamp, referenceDate = new Date()) {
  const match = rawTimestamp.match(
    /^(?<month>[A-Z][a-z]{2})\s+(?<day>\d{1,2}) (?<hour>\d{2}):(?<minute>\d{2}):(?<second>\d{2})$/
  );

  if (!match?.groups) {
    return new Date().toISOString();
  }

  const { month, day, hour, minute, second } = match.groups;
  const parsedDate = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      MONTHS[month],
      Number(day),
      Number(hour),
      Number(minute),
      Number(second)
    )
  );

  if (parsedDate.getTime() - referenceDate.getTime() > 24 * 60 * 60 * 1000) {
    parsedDate.setUTCFullYear(parsedDate.getUTCFullYear() - 1);
  }

  return parsedDate.toISOString();
}

function parseSyslogEnvelope(line) {
  const match = line.match(
    /^(?<timestamp>[A-Z][a-z]{2}\s+\d{1,2} \d{2}:\d{2}:\d{2}) (?<host>\S+) (?<program>[^\s:\[]+)(?:\[(?<pid>\d+)\])?: (?<message>.*)$/
  );

  if (!match?.groups) {
    return null;
  }

  return {
    timestamp: parseSyslogStyleTimestamp(match.groups.timestamp),
    host: match.groups.host,
    program: match.groups.program,
    pid: match.groups.pid || null,
    message: match.groups.message
  };
}

function baseMetadata(sensorId, eventCategory, severity, extra = {}) {
  return {
    sensorId,
    eventCategory,
    severity,
    ...extra
  };
}

export function parseNginxAccessLine(line) {
  const match = line.match(
    /^(?<ip>\S+) \S+ \S+ \[(?<timestamp>[^\]]+)\] "(?<method>[A-Z]+) (?<path>[^"]*?) HTTP\/[\d.]+" (?<status>\d{3}) (?<bytes>\d+|-)/
  );

  if (!match?.groups) {
    return null;
  }

  const statusCode = Number.parseInt(match.groups.status, 10);

  if (statusCode < 400) {
    return null;
  }

  return {
    source: "nginx",
    ip: match.groups.ip,
    statusCode,
    matchedAt: parseNginxTimestamp(match.groups.timestamp),
    rawLine: line,
    metadata: baseMetadata("nginx", "http_error", statusCode >= 500 ? "high" : "medium", {
      method: match.groups.method,
      path: match.groups.path
    })
  };
}

export function parseFail2BanLine(line) {
  const match = line.match(
    /^(?<timestamp>\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:,\d{3})?) .*?\[(?<jail>[^\]]+)\] (?<action>Ban|Unban) (?<ip>\S+)$/
  );

  if (!match?.groups || match.groups.action !== "Ban") {
    return null;
  }

  return {
    source: "fail2ban",
    ip: match.groups.ip,
    statusCode: null,
    matchedAt: new Date(match.groups.timestamp.replace(",", ".")).toISOString(),
    rawLine: line,
    metadata: baseMetadata("fail2ban", "ban", "high", {
      action: match.groups.action,
      jail: match.groups.jail
    })
  };
}

export function parseAuthLogLine(line) {
  const envelope = parseSyslogEnvelope(line);

  if (!envelope || envelope.program !== "sshd") {
    return null;
  }

  const failedPasswordMatch = envelope.message.match(
    /^Failed password for (?:(invalid user) )?(?<username>\S+) from (?<ip>\S+) port (?<port>\d+)/
  );

  if (failedPasswordMatch?.groups) {
    return {
      source: "authlog",
      ip: failedPasswordMatch.groups.ip,
      statusCode: null,
      matchedAt: envelope.timestamp,
      rawLine: line,
      metadata: baseMetadata(
        "authlog",
        failedPasswordMatch[1] ? "ssh_invalid_user" : "ssh_failed_password",
        failedPasswordMatch[1] ? "high" : "medium",
        {
          program: envelope.program,
          host: envelope.host,
          username: failedPasswordMatch.groups.username,
          port: Number.parseInt(failedPasswordMatch.groups.port, 10)
        }
      )
    };
  }

  const invalidUserMatch = envelope.message.match(
    /^Invalid user (?<username>\S+) from (?<ip>\S+) port (?<port>\d+)/
  );

  if (invalidUserMatch?.groups) {
    return {
      source: "authlog",
      ip: invalidUserMatch.groups.ip,
      statusCode: null,
      matchedAt: envelope.timestamp,
      rawLine: line,
      metadata: baseMetadata("authlog", "ssh_invalid_user", "high", {
        program: envelope.program,
        host: envelope.host,
        username: invalidUserMatch.groups.username,
        port: Number.parseInt(invalidUserMatch.groups.port, 10)
      })
    };
  }

  const maxAttemptsMatch = envelope.message.match(
    /maximum authentication attempts exceeded .* from (?<ip>\S+) port (?<port>\d+)/
  );

  if (maxAttemptsMatch?.groups) {
    const usernameMatch = envelope.message.match(
      /maximum authentication attempts exceeded for (?:(?:invalid user )?(?<username>\S+)|(?<descriptor>.*?)) from/
    );

    return {
      source: "authlog",
      ip: maxAttemptsMatch.groups.ip,
      statusCode: null,
      matchedAt: envelope.timestamp,
      rawLine: line,
      metadata: baseMetadata("authlog", "ssh_max_auth_attempts", "high", {
        program: envelope.program,
        host: envelope.host,
        username: usernameMatch?.groups?.username || null,
        port: Number.parseInt(maxAttemptsMatch.groups.port, 10)
      })
    };
  }

  return null;
}

export function parseSyslogLine(line) {
  const envelope = parseSyslogEnvelope(line);

  if (!envelope) {
    return null;
  }

  const candidates = [
    {
      eventCategory: "memory_pressure",
      severity: "critical",
      pattern: /(Out of memory|oom-killer|Killed process \d+ .* out of memory|invoked oom-killer)/i
    },
    {
      eventCategory: "filesystem_io_error",
      severity: "high",
      pattern: /(I\/O error|Buffer I\/O error|blk_update_request|EXT4-fs error|XFS .*Corruption|Input\/output error)/i
    },
    {
      eventCategory: "process_crash",
      severity: "critical",
      pattern: /(segfault at|general protection fault|kernel panic|BUG: unable to handle|trap invalid opcode)/i
    },
    {
      eventCategory: "disk_pressure",
      severity: "high",
      pattern: /(No space left on device|Remounting filesystem read-only|Read-only file system|disk full|Filesystem has been remounted read-only)/i
    }
  ];

  const matchedRule = candidates.find((candidate) => candidate.pattern.test(envelope.message));

  if (!matchedRule) {
    return null;
  }

  return {
    source: "syslog",
    ip: null,
    statusCode: null,
    matchedAt: envelope.timestamp,
    rawLine: line,
    metadata: baseMetadata("syslog", matchedRule.eventCategory, matchedRule.severity, {
      program: envelope.program,
      host: envelope.host
    })
  };
}
