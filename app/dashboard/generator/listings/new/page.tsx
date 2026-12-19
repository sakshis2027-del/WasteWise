
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

type Classification = {
  polymer: string;
  confidence: string;
  explanation: string;
  matchedTerms: string[];
};

type PricingRecommendation = {
  recommendedPrice: number;
  minimumPrice: number;
  maximumPrice: number;
  averagePrice: number;
  comparableCount: number;
  comparisonScope: string;
  explanation: string;
  aiExplanationGenerated: boolean;
  disclaimer: string;
};

function classifyMaterial(description: string): Classification {
  const text = description.toLowerCase();

  const rules = [
    {
      polymer: "HDPE",
      terms: [
        "hdpe",
        "high density polyethylene",
        "high-density polyethylene",
      ],
    },
    {
      polymer: "LDPE",
      terms: [
        "ldpe",
        "low density polyethylene",
        "low-density polyethylene",
        "lldpe",
      ],
    },
    {
      polymer: "PET",
      terms: [
        "pet",
        "polyethylene terephthalate",
        "polyester bottle",
      ],
    },
    {
      polymer: "PP",
      terms: ["polypropylene", "pp plastic", "pp scrap"],
    },
    {
      polymer: "PVC",
      terms: ["pvc", "polyvinyl chloride"],
    },
    {
      polymer: "PS",
      terms: ["polystyrene", "thermocol", "eps", "ps plastic"],
    },
  ];

  const matches = rules
    .map((rule) => ({
      ...rule,
      matchedTerms: rule.terms.filter((term) => {
        if (term === "pet" || term === "eps" || term === "lldpe") {
          return new RegExp(`\\b${term}\\b`, "i").test(text);
        }

        if (term === "pp plastic" || term === "pp scrap") {
          return text.includes(term);
        }

        if (term === "pvc" || term === "hdpe" || term === "ldpe") {
          return new RegExp(`\\b${term}\\b`, "i").test(text);
        }

        return text.includes(term);
      }),
    }))
    .filter((rule) => rule.matchedTerms.length > 0);

  if (matches.length === 0) {
    return {
      polymer: "Other",
      confidence: "Low",
      explanation:
        "No recognised polymer identifier was found. Please check the material specification or packaging label manually.",
      matchedTerms: [],
    };
  }

  if (matches.length > 1) {
    return {
      polymer: "Other",
      confidence: "Low",
      explanation:
        "The description contains terms associated with multiple polymer types. Please verify the composition before selecting a polymer.",
      matchedTerms: matches.flatMap((rule) => rule.matchedTerms),
    };
  }

  const match = matches[0];

  return {
    polymer: match.polymer,
    confidence: "Suggested",
    explanation:
      `The description contains terminology associated with ${match.polymer}. Verify the material using its label or technical specification before publishing.`,
    matchedTerms: match.matchedTerms,
  };
}

export default function NewListingPage() {
  const router = useRouter();
  const supabase = createClient();

  const [materialName, setMaterialName] = useState("");
  const [polymerType, setPolymerType] = useState("HDPE");
  const [quantity, setQuantity] = useState("");
  const [quality, setQuality] = useState("Clean");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [availableFrom, setAvailableFrom] = useState("");
  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [classification, setClassification] =
    useState<Classification | null>(null);

  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingRecommendation, setPricingRecommendation] =
    useState<PricingRecommendation | null>(null);

  function handleClassification() {
    if (!materialName.trim()) {
      setMessage("Enter a material description before classification.");
      return;
    }

    setMessage("");
    setClassification(classifyMaterial(materialName));
  }

  async function handleRecommendPrice() {
    setMessage("");
    setPricingRecommendation(null);

    if (
      !polymerType ||
      !quality ||
      !quantity ||
      Number(quantity) <= 0 ||
      !city.trim() ||
      !state.trim()
    ) {
      setMessage(
        "Enter polymer, quantity, quality, city and state before requesting AI pricing."
      );
      return;
    }

    setPricingLoading(true);

    try {
      const response = await fetch("/api/ai-pricing", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          polymerType,
          quality,
          quantity: Number(quantity),
          city: city.trim(),
          state: state.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setMessage(
          result.error || "Unable to generate pricing recommendation."
        );
        return;
      }

      setPricingRecommendation(result);
    } catch {
      setMessage("Unable to connect to the AI pricing service.");
    } finally {
      setPricingLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (Number(quantity) <= 0) {
      setMessage("Quantity must be greater than zero.");
      return;
    }

    if (price && Number(price) < 0) {
      setMessage("Price cannot be negative.");
      return;
    }

    setLoading(true);

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setMessage("Please log in again.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError || profile?.role !== "generator") {
        setMessage("Only generator accounts can create waste listings.");
        return;
      }

      const { data: business, error: businessError } = await supabase
        .from("businesses")
        .select("id")
        .eq("owner_user_id", user.id)
        .single();

      if (businessError || !business) {
        setMessage("Please complete your business profile first.");
        return;
      }

      const { error } = await supabase.from("materials").insert({
        business_id: business.id,
        created_by: user.id,
        listing_type: "waste",
        material_name: materialName.trim(),
        polymer_type: polymerType,
        quantity_kg: Number(quantity),
        quality,
        city: city.trim(),
        state: state.trim(),
        available_from: availableFrom || null,
        indicative_price_per_kg: price ? Number(price) : null,
        status: "active",
      });

      if (error) {
        setMessage(error.message);
        return;
      }

      router.push("/dashboard/generator");
      router.refresh();
    } catch {
      setMessage("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputStyle = {
    width: "100%",
    padding: "12px",
    marginTop: "7px",
    borderRadius: "8px",
    border: "1px solid #d1d5db",
    background: "white",
    color: "#111827",
  } as const;

  const secondaryButtonStyle = {
    padding: "10px 16px",
    background: "#176b43",
    color: "white",
    border: "none",
    borderRadius: 8,
    fontWeight: 600,
    cursor: "pointer",
  } as const;

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f3f7f4",
        padding: "40px 20px",
        color: "#172b23",
      }}
    >
      <div
        style={{
          maxWidth: "700px",
          margin: "0 auto",
          background: "white",
          padding: "32px",
          borderRadius: "16px",
          boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
        }}
      >
        <a href="/dashboard/generator" style={{ color: "#16804a" }}>
          ← Back to dashboard
        </a>

        <h1 style={{ fontSize: "28px", fontWeight: 700, marginTop: "24px" }}>
          Create Material Listing
        </h1>

        <p style={{ color: "#64748b", marginTop: "8px", marginBottom: "28px" }}>
          Add details of the industrial plastic waste available at your facility.
        </p>

        <form onSubmit={handleSubmit}>
          <label>
            Material name or description *
            <input
              style={inputStyle}
              value={materialName}
              onChange={(e) => {
                setMaterialName(e.target.value);
                setClassification(null);
              }}
              placeholder="e.g. Clean industrial HDPE drums"
              required
            />
          </label>

          <div
            style={{
              marginTop: 12,
              padding: 17,
              borderRadius: 10,
              background: "#ecfdf5",
              border: "1px solid #bbf7d0",
            }}
          >
            <div style={{ fontWeight: 700, color: "#166534" }}>
              ✨ WasteWise Material Classification Assistant
            </div>

            <p style={{ fontSize: 13, color: "#475569", marginTop: 7 }}>
              Analyse the material description to receive a polymer suggestion.
              This free rule-based assistant uses recognised material terms.
            </p>

            <button
              type="button"
              onClick={handleClassification}
              style={{
                marginTop: 13,
                ...secondaryButtonStyle,
              }}
            >
              Classify Material
            </button>

            {classification && (
              <div
                style={{
                  marginTop: 16,
                  padding: 14,
                  background: "white",
                  borderRadius: 8,
                  border: "1px solid #d1fae5",
                }}
              >
                <p style={{ fontSize: 13, color: "#64748b" }}>
                  Suggested polymer
                </p>

                <p
                  style={{
                    fontSize: 23,
                    fontWeight: 800,
                    color: "#166534",
                    marginTop: 4,
                  }}
                >
                  {classification.polymer}
                </p>

                <p style={{ fontSize: 12, marginTop: 7, color: "#475569" }}>
                  Confidence: {classification.confidence}
                </p>

                <p style={{ fontSize: 13, marginTop: 9, color: "#334155" }}>
                  {classification.explanation}
                </p>

                {classification.matchedTerms.length > 0 && (
                  <p style={{ fontSize: 12, marginTop: 8, color: "#64748b" }}>
                    Matched terms: {classification.matchedTerms.join(", ")}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setPolymerType(classification.polymer)}
                  style={{
                    marginTop: 13,
                    padding: "9px 13px",
                    border: "none",
                    borderRadius: 7,
                    background: "#dcfce7",
                    color: "#166534",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Use Suggested Polymer
                </button>

                <p style={{ fontSize: 11, color: "#64748b", marginTop: 10 }}>
                  Always verify polymer composition using material labels or
                  technical specifications. This is not laboratory testing or
                  official material certification.
                </p>
              </div>
            )}
          </div>

          <div style={{ marginTop: 20 }}>
            <label>
              Polymer type *
              <select
                style={inputStyle}
                value={polymerType}
                onChange={(e) => {
                  setPolymerType(e.target.value);
                  setPricingRecommendation(null);
                }}
              >
                {["HDPE", "LDPE", "PET", "PP", "PVC", "PS", "Other"].map(
                  (type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  )
                )}
              </select>
            </label>
          </div>

          <div style={{ marginTop: 20 }}>
            <label>
              Quantity (kg) *
              <input
                style={inputStyle}
                type="number"
                min="1"
                step="0.01"
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  setPricingRecommendation(null);
                }}
                placeholder="e.g. 2000"
                required
              />
            </label>
          </div>

          <div style={{ marginTop: 20 }}>
            <label>
              Material quality *
              <select
                style={inputStyle}
                value={quality}
                onChange={(e) => {
                  setQuality(e.target.value);
                  setPricingRecommendation(null);
                }}
              >
                <option value="Clean">Clean</option>
                <option value="Contaminated">Contaminated</option>
              </select>
            </label>
          </div>

          <div style={{ marginTop: 20 }}>
            <label>
              City *
              <input
                style={inputStyle}
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setPricingRecommendation(null);
                }}
                placeholder="e.g. Patna"
                required
              />
            </label>
          </div>

          <div style={{ marginTop: 20 }}>
            <label>
              State *
              <input
                style={inputStyle}
                value={state}
                onChange={(e) => {
                  setState(e.target.value);
                  setPricingRecommendation(null);
                }}
                placeholder="e.g. Bihar"
                required
              />
            </label>
          </div>

          <div style={{ marginTop: 20 }}>
            <label>
              Available from
              <input
                style={inputStyle}
                type="date"
                value={availableFrom}
                onChange={(e) => setAvailableFrom(e.target.value)}
              />
            </label>
          </div>

          {/* AI-Based Pricing */}
          <div
            style={{
              marginTop: 24,
              padding: 18,
              borderRadius: 10,
              background: "#eff6ff",
              border: "1px solid #bfdbfe",
            }}
          >
            <h2
              style={{
                fontSize: 18,
                fontWeight: 700,
                color: "#1e40af",
              }}
            >
              ✨ AI-Based Material Pricing
            </h2>

            <p
              style={{
                fontSize: 13,
                color: "#475569",
                marginTop: 7,
                lineHeight: 1.6,
              }}
            >
              Get a suggested selling price based on comparable WasteWise
              material listings, considering polymer type, quality and
              location. The recommendation uses actual listing prices rather
              than an invented market price.
            </p>

            <button
              type="button"
              onClick={handleRecommendPrice}
              disabled={pricingLoading}
              style={{
                marginTop: 14,
                padding: "11px 16px",
                background: pricingLoading ? "#94a3b8" : "#1d4ed8",
                color: "white",
                border: "none",
                borderRadius: 8,
                fontWeight: 600,
                cursor: pricingLoading ? "not-allowed" : "pointer",
              }}
            >
              {pricingLoading
                ? "Analysing comparable listings..."
                : "Get AI Price Recommendation"}
            </button>

            {pricingRecommendation && (
              <div
                style={{
                  marginTop: 18,
                  padding: 16,
                  background: "white",
                  borderRadius: 9,
                  border: "1px solid #dbeafe",
                }}
              >
                <p style={{ fontSize: 13, color: "#64748b" }}>
                  Recommended indicative price
                </p>

                <p
                  style={{
                    fontSize: 30,
                    fontWeight: 800,
                    color: "#166534",
                    marginTop: 5,
                  }}
                >
                  ₹
                  {Number(
                    pricingRecommendation.recommendedPrice
                  ).toFixed(2)}
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 500,
                      color: "#64748b",
                    }}
                  >
                    {" "}
                    / kg
                  </span>
                </p>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: 12,
                    marginTop: 16,
                  }}
                >
                  <div>
                    <p style={{ fontSize: 12, color: "#64748b" }}>
                      Minimum observed
                    </p>
                    <p style={{ fontWeight: 700, marginTop: 3 }}>
                      ₹{Number(pricingRecommendation.minimumPrice).toFixed(2)}
                    </p>
                  </div>

                  <div>
                    <p style={{ fontSize: 12, color: "#64748b" }}>
                      Maximum observed
                    </p>
                    <p style={{ fontWeight: 700, marginTop: 3 }}>
                      ₹{Number(pricingRecommendation.maximumPrice).toFixed(2)}
                    </p>
                  </div>

                  <div>
                    <p style={{ fontSize: 12, color: "#64748b" }}>
                      Average observed
                    </p>
                    <p style={{ fontWeight: 700, marginTop: 3 }}>
                      ₹{Number(pricingRecommendation.averagePrice).toFixed(2)}
                    </p>
                  </div>

                  <div>
                    <p style={{ fontSize: 12, color: "#64748b" }}>
                      Comparable listings
                    </p>
                    <p style={{ fontWeight: 700, marginTop: 3 }}>
                      {pricingRecommendation.comparableCount}
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    marginTop: 15,
                    padding: 11,
                    background: "#f8fafc",
                    borderRadius: 7,
                  }}
                >
                  <p style={{ fontSize: 12, color: "#64748b" }}>
                    Comparison coverage
                  </p>
                  <p
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: "#334155",
                      marginTop: 4,
                    }}
                  >
                    {pricingRecommendation.comparisonScope}
                  </p>
                </div>

                <p
                  style={{
                    fontSize: 13,
                    color: "#334155",
                    marginTop: 14,
                    lineHeight: 1.6,
                  }}
                >
                  {pricingRecommendation.explanation}
                </p>

                <button
                  type="button"
                  onClick={() =>
                    setPrice(
                      Number(
                        pricingRecommendation.recommendedPrice
                      ).toFixed(2)
                    )
                  }
                  style={{
                    marginTop: 15,
                    padding: "10px 14px",
                    background: "#dcfce7",
                    color: "#166534",
                    border: "1px solid #86efac",
                    borderRadius: 8,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Apply Recommended Price
                </button>

                <p
                  style={{
                    fontSize: 11,
                    color: "#64748b",
                    marginTop: 12,
                    lineHeight: 1.5,
                  }}
                >
                  {pricingRecommendation.disclaimer ||
                    "This is an indicative recommendation based on available comparable listings. Actual prices may vary with market conditions, transportation, quantity and material specifications."}
                </p>
              </div>
            )}
          </div>

          <div style={{ marginTop: 20 }}>
            <label>
              Indicative price per kg (₹)
              <input
                style={inputStyle}
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Enter manually or apply AI recommendation"
              />
            </label>
          </div>

          {message && (
            <p
              style={{
                color: "#dc2626",
                marginTop: "18px",
                fontSize: 14,
              }}
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              marginTop: "28px",
              padding: "14px",
              background: "#176b43",
              color: "white",
              border: "none",
              borderRadius: "9px",
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading ? "Creating listing..." : "Publish Material Listing"}
          </button>
        </form>
      </div>
    </main>
  );
}
