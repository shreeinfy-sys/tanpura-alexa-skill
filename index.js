const path = require("path");
const express = require("express");
const Alexa = require("ask-sdk-core");
const { ExpressAdapter } = require("ask-sdk-express-adapter");

// Render sets RENDER_EXTERNAL_URL automatically
const BASE_URL = (process.env.RENDER_EXTERNAL_URL || "https://tanpura-alexa-skill.onrender.com").replace(/\/$/, "");

const PITCHES = { c: "C", cs: "C sharp", d: "D", ds: "D sharp", e: "E", f: "F",
  fs: "F sharp", g: "G", gs: "G sharp", a: "A", as: "A sharp", b: "B" };

// Returns the slot's ID from the voice model, null if empty, "?" if not understood
function slotId(handlerInput, name) {
  const slot = Alexa.getSlot(handlerInput.requestEnvelope, name);
  if (!slot || !slot.value) return null;
  const match = slot.resolutions?.resolutionsPerAuthority?.find(r => r.status.code === "ER_SUCCESS_MATCH");
  return match ? match.values[0].value.id : "?";
}

// The token remembers tuning and pitch, e.g. "pa|cs|1735550000000"
function currentTrack(handlerInput) {
  const token = handlerInput.requestEnvelope.context.AudioPlayer?.token;
  if (!token) return null;
  const [tuning, pitch] = token.split("|");
  return { tuning, pitch, token };
}

const urlFor = (tuning, pitch) => `${BASE_URL}/audio/${tuning}-${pitch}.mp3`;
const newToken = (tuning, pitch) => `${tuning}|${pitch}|${Date.now()}`;

function play(handlerInput, tuning, pitch, speech) {
  const builder = handlerInput.responseBuilder;
  if (speech) builder.speak(speech);
  return builder
    .addAudioPlayerPlayDirective("REPLACE_ALL", urlFor(tuning, pitch), newToken(tuning, pitch), 0)
    .withShouldEndSession(true)
    .getResponse();
}

const isIntent = (h, ...names) =>
  Alexa.getRequestType(h.requestEnvelope) === "IntentRequest" &&
  names.includes(Alexa.getIntentName(h.requestEnvelope));
const isType = (h, ...types) => types.includes(Alexa.getRequestType(h.requestEnvelope));

const LaunchHandler = {
  canHandle: h => isType(h, "LaunchRequest"),
  handle: h => h.responseBuilder
    .speak("Welcome to Tanpura. Which pitch would you like?")
    .reprompt("Please say a pitch, such as C or D sharp.")
    .getResponse()
};

const PlayHandler = {
  canHandle: h => isIntent(h, "PlayTanpuraIntent"),
  handle(h) {
    const now = currentTrack(h);
    const pitch = slotId(h, "pitch") || now?.pitch || "c";
    const asked = slotId(h, "tuning");
    const tuning = asked && asked !== "?" ? asked : now?.tuning || "pa";
    if (!PITCHES[pitch]) {
      return h.responseBuilder.speak("I didn't catch the pitch. Which one?")
        .reprompt("Say a pitch, such as C or D sharp.").getResponse();
    }
    return play(h, tuning, pitch, `Tanpura in ${PITCHES[pitch]}, ${tuning === "ma" ? "Ma" : "Pa"} tuning.`);
  }
};

const ResumeHandler = {
  canHandle: h => isIntent(h, "AMAZON.ResumeIntent") || isType(h, "PlaybackController.PlayCommandIssued"),
  handle(h) {
    const now = currentTrack(h) || { tuning: "pa", pitch: "c" };
    return play(h, now.tuning, now.pitch);
  }
};

const StopHandler = {
  canHandle: h => isIntent(h, "AMAZON.PauseIntent", "AMAZON.StopIntent", "AMAZON.CancelIntent") ||
    isType(h, "PlaybackController.PauseCommandIssued"),
  handle: h => h.responseBuilder.addAudioPlayerStopDirective().withShouldEndSession(true).getResponse()
};

// Queue the same drone again shortly before it ends, so it keeps playing
const LoopHandler = {
  canHandle: h => isType(h, "AudioPlayer.PlaybackNearlyFinished"),
  handle(h) {
    const previous = h.requestEnvelope.request.token;
    const [tuning, pitch] = previous.split("|");
    return h.responseBuilder
      .addAudioPlayerPlayDirective("ENQUEUE", urlFor(tuning, pitch), newToken(tuning, pitch), 0, previous)
      .getResponse();
  }
};

const HelpHandler = {
  canHandle: h => isIntent(h, "AMAZON.HelpIntent", "AMAZON.FallbackIntent"),
  handle: h => h.responseBuilder
    .speak("Say, play C sharp, or, play D with Ma tuning. Which pitch would you like?")
    .reprompt("Which pitch would you like?")
    .getResponse()
};

// Other playback events need an empty reply, with no speech
const QuietHandler = {
  canHandle: h => !isType(h, "LaunchRequest", "IntentRequest"),
  handle(h) {
    const request = h.requestEnvelope.request;
    if (request.error) console.log("Alexa reported:", JSON.stringify(request.error));
    return h.responseBuilder.getResponse();
  }
};

const skill = Alexa.SkillBuilders.custom()
  .withSkillId(process.env.ALEXA_SKILL_ID)
  .addRequestHandlers(LaunchHandler, PlayHandler, ResumeHandler, StopHandler,
    LoopHandler, HelpHandler, QuietHandler)
  .addErrorHandlers({
    canHandle: () => true,
    handle(h, error) {
      console.log("Error:", error.stack);
      return h.responseBuilder.speak("Sorry, something went wrong.").getResponse();
    }
  })
  .create();

const app = express();
app.use((req, res, next) => { console.log("Incoming request:", req.method, req.url); next(); });
app.get("/", (req, res) => res.send("Tanpura Alexa backend is running."));
app.use("/audio", express.static(path.join(__dirname, "audio")));
app.post("/", new ExpressAdapter(skill, true, true).getRequestHandlers());

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => console.log(`Tanpura server running on port ${PORT}`));
