import assert from "node:assert/strict";
import test from "node:test";
import { analyzeDisease, diagnoseGovernmentDisease } from "../controllers/diseaseController.js";
import { diagnoseBySymptoms } from "../services/governmentDiseaseDiagnosisService.js";

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53
]);

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test("analyzeDisease preserves heuristic fallback contract without fake disease name or confidence", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        success: true,
        mode: "heuristic",
        is_diagnosis: false,
        warning: "Model unavailable: this is a rough colour check, not a diagnosis. Consult the nearest RSK/KVK officer.",
        prediction: {
          mode: "heuristic",
          is_diagnosis: false,
          prediction: null,
          confidence: null,
          confidence_percent: null,
          prediction_source: "heuristic_fallback",
          symptoms: ["Visual colour check only."]
        }
      };
    }
  });

  try {
    const req = {
      user: { id: "user-heuristic-test" },
      body: { crop: "Rice" },
      file: {
        buffer: VALID_PNG_BUFFER,
        mimetype: "image/png",
        originalname: "leaf.png"
      }
    };
    const res = createResponse();
    await analyzeDisease(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.mode, "heuristic");
    assert.equal(res.body.is_diagnosis, false);
    assert.equal(res.body.source, "fallback");
    assert.equal(res.body.prediction.prediction, null);
    assert.equal(res.body.prediction.confidence, null);
    assert.equal(res.body.prediction.confidence_percent, null);
    assert.deepEqual(res.body.results, []);
    assert.match(res.body.warning, /RSK\/KVK/i);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("analyzeDisease returns full MobileNetV2 diagnosis in model mode", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        success: true,
        mode: "model",
        is_diagnosis: true,
        prediction: {
          mode: "model",
          is_diagnosis: true,
          prediction: "Tomato with Early Blight",
          crop: "Tomato",
          confidence: 0.92,
          confidence_percent: 92,
          top_predictions: [{ class: "Tomato with Early Blight", score: 0.92, score_percent: 92 }],
          symptoms: ["Concentric rings on leaves"],
          recommendation: "Prune lower infected leaves.",
          prediction_source: "mobilenet_v2_deep_learning"
        }
      };
    }
  });

  try {
    const req = {
      user: { id: "user-model-test" },
      body: { crop: "Tomato" },
      file: {
        buffer: VALID_PNG_BUFFER,
        mimetype: "image/png",
        originalname: "tomato.png"
      }
    };
    const res = createResponse();
    await analyzeDisease(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.mode, "model");
    assert.equal(res.body.is_diagnosis, true);
    assert.equal(res.body.source, "ml_model");
    assert.equal(res.body.prediction.prediction, "Tomato with Early Blight");
    assert.equal(res.body.prediction.confidence_percent, 92);
    assert.ok(res.body.verifiedIcarAdvisory);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("analyzeDisease rejects non-leaf bottle images without fake diagnosis or confidence", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        success: true,
        mode: "non_leaf",
        is_diagnosis: false,
        is_plant_leaf: false,
        warning: "No crop leaf detected in this image (non-plant object or unclear background). Please upload a close-up photograph of a crop leaf.",
        prediction: {
          mode: "non_leaf",
          is_diagnosis: false,
          is_plant_leaf: false,
          prediction: null,
          confidence: null,
          confidence_percent: null,
          leaf_validation: { is_plant_leaf: false, green_percent: 1.2, leaf_tone_percent: 2.0 },
          prediction_source: "non_leaf_rejected"
        }
      };
    }
  });

  try {
    const req = {
      user: { id: "user-bottle-test" },
      body: { crop: "Rice" },
      file: {
        buffer: VALID_PNG_BUFFER,
        mimetype: "image/png",
        originalname: "bottle.png"
      }
    };
    const res = createResponse();
    await analyzeDisease(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.mode, "non_leaf");
    assert.equal(res.body.is_diagnosis, false);
    assert.equal(res.body.is_plant_leaf, false);
    assert.equal(res.body.prediction.prediction, null);
    assert.equal(res.body.prediction.confidence_percent, null);
    assert.deepEqual(res.body.results, []);
    assert.equal(res.body.report, undefined);
    assert.match(res.body.warning, /No crop leaf detected/i);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("diagnoseBySymptoms tokenizes UI symptom chips accurately for Rice and Chilli", () => {
  const riceResult = diagnoseBySymptoms({
    crop: "Rice",
    symptoms: ["Spindle / diamond-shaped spots with grey center"],
    plantPart: "Leaf",
    district: "Raichur"
  });
  assert.equal(riceResult.success, true);
  assert.ok(riceResult.matches.length >= 1);
  assert.match(riceResult.matches[0].name, /Rice Blast/i);
  assert.ok(riceResult.matches[0].match_score > 0);

  const chilliResult = diagnoseBySymptoms({
    crop: "Chilli",
    symptoms: ["Upward curling and cupping of leaflets"],
    plantPart: "Leaf",
    district: "Raichur"
  });
  assert.equal(chilliResult.success, true);
  assert.ok(chilliResult.matches.length >= 1);
  assert.match(chilliResult.matches[0].name, /Chilli Leaf Curl/i);
  assert.ok(chilliResult.matches[0].match_score > 0);
});

test("diagnoseGovernmentDisease returns ICAR crop pathology reference without fake AI confidence", async () => {
  const req = {
    user: { id: "user-gov-test" },
    body: { crop: "Rice", district: "Raichur" },
    file: {
      buffer: VALID_PNG_BUFFER,
      mimetype: "image/png",
      originalname: "rice-leaf.png"
    }
  };
  const res = createResponse();
  await diagnoseGovernmentDisease(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.mode, "heuristic");
  assert.equal(res.body.is_diagnosis, false);
  assert.equal(res.body.prediction.confidence_percent, null);
  assert.ok(Array.isArray(res.body.cropPathologyReference));
  assert.ok(res.body.cropPathologyReference.some((item) => /Rice Blast/i.test(item.name)));
});
