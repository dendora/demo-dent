import { CLINIC } from "./clinic";
import { buildFirstMessage, buildSystemPrompt } from "./prompt";
import { TOOL_DEFINITIONS } from "./tools";

export interface VapiBuildOptions {
  publicBaseUrl?: string;
  webhookSecret?: string;
  voiceProvider?: "azure" | "11labs";
  azureVoiceId?: string;
  elevenLabsVoiceId?: string;
  elevenLabsModel?: string;
  transcriberProvider?: "deepgram" | "azure";
  llmModel?: string;
  transferPhoneNumber?: string;
  recordingEnabled?: boolean;
}

export function vapiOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): VapiBuildOptions {
  return {
    publicBaseUrl: env.PUBLIC_BASE_URL,
    webhookSecret: env.VAPI_WEBHOOK_SECRET,
    voiceProvider: env.VAPI_VOICE_PROVIDER === "11labs" ? "11labs" : "azure",
    azureVoiceId: env.AZURE_VOICE_ID,
    elevenLabsVoiceId: env.ELEVENLABS_VOICE_ID,
    elevenLabsModel: env.ELEVENLABS_MODEL,
    transcriberProvider: env.VAPI_TRANSCRIBER_PROVIDER === "azure" ? "azure" : "deepgram",
    llmModel: env.VAPI_LLM_MODEL,
    transferPhoneNumber: env.TRANSFER_PHONE_NUMBER,
    recordingEnabled: env.RECORDING_ENABLED === "true",
  };
}

/** Body for POST https://api.vapi.ai/assistant (and PATCH /assistant/:id). */
export function buildVapiAssistant(options: VapiBuildOptions = {}) {
  const baseUrl = (options.publicBaseUrl || "https://YOUR-PUBLIC-URL.example").replace(/\/$/, "");
  const server = {
    url: `${baseUrl}/api/vapi/tools`,
    timeoutSeconds: 15,
    ...(options.webhookSecret ? { headers: { "x-vapi-secret": options.webhookSecret } } : {}),
  };

  const voice =
    options.voiceProvider === "11labs"
      ? {
          provider: "11labs",
          voiceId: options.elevenLabsVoiceId || "REPLACE_WITH_ELEVENLABS_VOICE_ID",
          model: options.elevenLabsModel || "eleven_flash_v2_5",
          language: "hu",
          stability: 0.5,
          similarityBoost: 0.75,
          // Sentence-level chunks keep the intonation of a sentence in one piece; comma splits made it rise mid-sentence.
          chunkPlan: { enabled: true, minCharacters: 30, punctuationBoundaries: [".", "!", "?"] },
        }
      : { provider: "azure", voiceId: options.azureVoiceId || "hu-HU-NoemiNeural" };

  const transcriber =
    options.transcriberProvider === "azure"
      ? { provider: "azure", language: "hu-HU" }
      : { provider: "deepgram", model: "nova-2", language: "hu", smartFormat: true };

  const toolMessages: Record<string, string> = {
    book_appointment: "Egy pillanat, rögzítem.",
    transfer_to_human: "Egy pillanat, feljegyzem.",
  };

  const tools: Record<string, unknown>[] = TOOL_DEFINITIONS.map((tool) => ({
    type: "function",
    function: tool,
    server,
    ...(toolMessages[tool.name]
      ? { messages: [{ type: "request-start", content: toolMessages[tool.name] }] }
      : {}),
  }));
  tools.push({ type: "endCall" });
  if (options.transferPhoneNumber) {
    tools.push({
      type: "transferCall",
      destinations: [
        {
          type: "number",
          number: options.transferPhoneNumber,
          message: "Kapcsolom a kollégámat, kérem, tartsa a vonalat.",
          description: "Élő recepciós kolléga",
        },
      ],
    });
  }

  return {
    name: `${CLINIC.agentName} – ${CLINIC.name}`.slice(0, 40),
    firstMessage: buildFirstMessage({ recordingEnabled: options.recordingEnabled }),
    firstMessageMode: "assistant-speaks-first",
    model: {
      provider: "openai",
      model: options.llmModel || "gpt-4o-mini",
      temperature: 0.3,
      maxTokens: 250,
      messages: [
        { role: "system", content: buildSystemPrompt({ recordingEnabled: options.recordingEnabled }) },
      ],
      tools,
    },
    voice,
    transcriber,
    // The history keeps the model's own text, not the speech-to-text of Anna's voice (which garbled it).
    modelOutputInMessagesEnabled: true,
    // Empty on purpose: PATCH keeps old fields, and a fixed farewell on top of the model's own made Anna say it twice.
    endCallMessage: "",
    endCallPhrases: ["szép napot kívánok", "viszonthallásra"],
    maxDurationSeconds: 300,
    artifactPlan: { recordingEnabled: Boolean(options.recordingEnabled) },
    metadata: { project: "dendora-ai-receptionist-demo", clinic: CLINIC.name },
  };
}

/** Best-effort body for Retell "Create Retell LLM" – verify against current Retell docs. */
export function buildRetellLlm(options: VapiBuildOptions = {}) {
  const baseUrl = (options.publicBaseUrl || "https://YOUR-PUBLIC-URL.example").replace(/\/$/, "");
  return {
    model: options.llmModel || "gpt-4o-mini",
    general_prompt: buildSystemPrompt({ recordingEnabled: options.recordingEnabled }),
    begin_message: buildFirstMessage({ recordingEnabled: options.recordingEnabled }),
    general_tools: [
      { type: "end_call", name: "end_call", description: "Hívás befejezése elköszönés után." },
      ...TOOL_DEFINITIONS.map((tool) => ({
        type: "custom",
        name: tool.name,
        description: tool.description,
        url: `${baseUrl}/api/retell/functions?token=REPLACE_WITH_RETELL_FUNCTION_TOKEN`,
        parameters: tool.parameters,
        speak_during_execution: tool.name !== "get_hours",
        execution_message_description: "Egy pillanat, rögzítem.",
        speak_after_execution: true,
      })),
    ],
  };
}
