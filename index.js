
const express = require("express");
const Alexa = require("ask-sdk-core");
const { ExpressAdapter } = require("ask-sdk-express-adapter");

const app = express();

const LaunchHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === "LaunchRequest";
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak("Welcome to Tanpura. Which pitch would you like?")
      .reprompt("Please say a pitch, such as C or D.")
      .getResponse();
  }
};

const PlayTanpuraHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === "PlayTanpuraIntent";
  },
  handle(handlerInput) {
    const pitch = handlerInput.requestEnvelope.request.intent.slots.pitch.value || "C";

    return handlerInput.responseBuilder
      .speak(`Tanpura pitch ${pitch} selected. Audio playback will be connected next.`)
      .getResponse();
  }
};

const StopHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === "StopTanpuraIntent";
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak("Tanpura stopped.")
      .getResponse();
  }
};

const HelpHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === "AMAZON.HelpIntent";
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak("You can ask me to play Tanpura in C, D, or another pitch.")
      .reprompt("Which pitch would you like?")
      .getResponse();
  }
};

const FallbackHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest";
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak("Sorry, I did not understand. Please try again.")
      .getResponse();
  }
};

const skill = Alexa.SkillBuilders.custom()
  .withSkillId(process.env.ALEXA_SKILL_ID)
  .addRequestHandlers(
    LaunchHandler,
    PlayTanpuraHandler,
    StopHandler,
    HelpHandler,
    FallbackHandler
  )
  .create();

const adapter = new ExpressAdapter(skill, true, true);

app.use((req, res, next) => {
  console.log("Incoming request:", req.method, req.url);
  next();
});

app.get("/", (req, res) => {
  console.log("Tanpura homepage accessed");
  res.send("Tanpura Alexa backend is running.");
});

app.post("/", adapter.getRequestHandlers());

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Tanpura server running on port ${PORT}`);
});
