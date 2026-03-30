import Discord from "discord.js";
import { getAlertTitle, getEmbedColor, getThreatFacts } from "./notifiers/presentation.js";

const { Client, Intents } = Discord;

const ActionRowBuilder = Discord.ActionRowBuilder || Discord.MessageActionRow;
const ButtonBuilder = Discord.ButtonBuilder || Discord.MessageButton;
const EmbedBuilder = Discord.EmbedBuilder || Discord.MessageEmbed;
const dangerButtonStyle = Discord.ButtonStyle?.Danger || "DANGER";

function buildClientOptions() {
  if (Discord.GatewayIntentBits) {
    return {
      intents: [Discord.GatewayIntentBits.Guilds]
    };
  }

  return {
    intents: [Intents.FLAGS.GUILDS]
  };
}

function isTextChannel(channel) {
  if (typeof channel?.isTextBased === "function") {
    return channel.isTextBased();
  }

  if (typeof channel?.isText === "function") {
    return channel.isText();
  }

  return Boolean(channel?.send);
}

function truncateStory(story) {
  if (story.length <= 4096) {
    return story;
  }

  return `${story.slice(0, 4093)}...`;
}

function buildFields(clientRecord, threatEvent, blacklist) {
  return getThreatFacts(clientRecord, threatEvent, blacklist).map(([name, value]) => ({
    name,
    value,
    inline: true
  }));
}

function buildComponents(clientRecord, threatEvent) {
  if (!threatEvent.ip || !clientRecord.features?.sharedBlacklist) {
    return [];
  }

  const button = new ButtonBuilder()
    .setCustomId(`global-block:${threatEvent.id}:${threatEvent.ip}`)
    .setLabel("Manually Block Globally")
    .setStyle(dangerButtonStyle);

  const row = new ActionRowBuilder().addComponents(button);
  return [row];
}

export class SecurityKnightBot {
  constructor({ token, securityService }) {
    this.id = "discord";
    this.token = token;
    this.securityService = securityService;
    this.client = token ? new Client(buildClientOptions()) : null;
  }

  isEnabled() {
    return Boolean(this.client);
  }

  canNotify(clientRecord) {
    return Boolean(
      clientRecord?.discordChannelId && clientRecord.features?.channels?.discord && this.client
    );
  }

  async start() {
    if (!this.client) {
      return;
    }

    this.client.once("ready", () => {
      console.log(`[discord] logged in as ${this.client.user.tag}`);
    });

    this.client.on("interactionCreate", async (interaction) => {
      if (!interaction.isButton()) {
        return;
      }

      if (!interaction.customId.startsWith("global-block:")) {
        return;
      }

      const [, threatId, ip] = interaction.customId.split(":");

      try {
        const blacklist = await this.securityService.promoteIpToGlobal({
          ip,
          threatId,
          actor: `discord:${interaction.user.id}`,
          reason: "manual_discord_button"
        });

        await interaction.reply({
          content: `Promoted ${ip} to the shared global blacklist. Distinct clients: ${blacklist.distinctClientCount}.`,
          ephemeral: true
        });
      } catch (error) {
        await interaction.reply({
          content: `Could not promote ${ip}: ${error.message}`,
          ephemeral: true
        });
      }
    });

    await this.client.login(this.token);
  }

  async notifyThreatAlert({ clientRecord, threatEvent, blacklist }) {
    const channel = await this.client.channels.fetch(clientRecord.discordChannelId);

    if (!isTextChannel(channel)) {
      throw new Error(`Discord channel ${clientRecord.discordChannelId} is not a text channel`);
    }

    const embed = new EmbedBuilder()
      .setTitle(getAlertTitle(clientRecord))
      .setColor(getEmbedColor(threatEvent, blacklist))
      .setDescription(truncateStory(threatEvent.story))
      .addFields(...buildFields(clientRecord, threatEvent, blacklist))
      .setTimestamp(new Date(threatEvent.createdAt));

    await channel.send({
      embeds: [embed],
      components: buildComponents(clientRecord, threatEvent)
    });

    return {
      notifier: this.id,
      status: "sent"
    };
  }
}
