import assert from "node:assert/strict";
import test from "node:test";
import { getMlServiceHeaders, getCropModelInfo, recommendCrops } from "../controllers/cropRecommendationController.js";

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

test("getMlServiceHeaders attaches X-Internal-Token when ML_INTERNAL_TOKEN is configured", () => {
  const prev = process.env.ML_INTERNAL_TOKEN;
  try {
    process.env.ML_INTERNAL_TOKEN = "secret-ml-token";
    const headers = getMlServiceHeaders({ "Content-Type": "application/json" });
    assert.equal(headers["X-Internal-Token"], "secret-ml-token");
    assert.equal(headers["Content-Type"], "application/json");

    delete process.env.ML_INTERNAL_TOKEN;
    const bareHeaders = getMlServiceHeaders({ "Content-Type": "application/json" });
    assert.equal(bareHeaders["X-Internal-Token"], undefined);
  } finally {
    if (prev === undefined) delete process.env.ML_INTERNAL_TOKEN;
    else process.env.ML_INTERNAL_TOKEN = prev;
  }
});

test("recommendCrops and getCropModelInfo forward X-Internal-Token to ML service", async () => {
  const prevToken = process.env.ML_INTERNAL_TOKEN;
  const prevUrl = process.env.ML_API_URL;
  const prevFetch = globalThis.fetch;
  const capturedCalls = [];

  process.env.ML_INTERNAL_TOKEN = "shared-internal-token-xyz";
  process.env.ML_API_URL = "http://ml.internal:8000";

  globalThis.fetch = async (url, init = {}) => {
    capturedCalls.push({ url, headers: init.headers || {} });
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          model_type: "RandomForestClassifier",
          recommendations: [{ crop: "cotton", score: 0.9, score_percent: 90 }]
        };
      }
    };
  };

  try {
    const res1 = createResponse();
    await recommendCrops({
      body: { N: 75, P: 45, K: 65, temperature: 29, humidity: 62, ph: 6.7, rainfall: 550 }
    }, res1);
    assert.equal(res1.statusCode, 200);

    const res2 = createResponse();
    await getCropModelInfo({}, res2);
    assert.equal(res2.statusCode, 200);

    assert.equal(capturedCalls.length, 2);
    for (const call of capturedCalls) {
      assert.equal(call.headers["X-Internal-Token"], "shared-internal-token-xyz");
    }
  } finally {
    globalThis.fetch = prevFetch;
    if (prevToken === undefined) delete process.env.ML_INTERNAL_TOKEN;
    else process.env.ML_INTERNAL_TOKEN = prevToken;
    if (prevUrl === undefined) delete process.env.ML_API_URL;
    else process.env.ML_API_URL = prevUrl;
  }
});
