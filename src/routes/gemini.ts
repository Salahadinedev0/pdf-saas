import { Router } from "express";
import { GoogleGenAI } from "@google/genai";

const router = Router();

// API Route: AI Vision Multimodal Analysis (Solution B) with highly resilient fallback chain and retries
router.post("/api/gemini/analyze", async (req, res) => {
  const { imageBase64 } = req.body;
  if (!imageBase64) {
    return res.status(400).json({ error: "imageBase64 parameter is required" });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ 
        error: "La clé API Gemini (GEMINI_API_KEY) n'est pas disponible ou configurée. Précisez la clé dans les Secrets de l'application." 
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });

    // Strip potential mime-type prefix (e.g., data:image/jpeg;base64,)
    const dataStr = imageBase64.replace(/^data:image\/[a-z]+;base64,/, "");

    const imagePart = {
      inlineData: {
        mimeType: "image/jpeg",
        data: dataStr,
      },
    };

    const textPart = {
      text: `Vous êtes un analyste de documents IA de premier plan.
Votre mission principale est d'analyser visuellement cette image de page PDF pour reconstruire fidèlement sa forme et sa disposition spatiale d'origine (mise en page géographique, forme, structure):
1. Repérez s'il s'agit d'un double formulaire ou de deux fiches de données (formulaire double juxtaposé horizontalement ou empilé verticalement).
2. Identifiez précisément tous les champs, en-têtes, textes d'accompagnement, cases à cocher, et lignes à remplir de chaque fiche ou section.
3. Restituez fidèlement tout le contenu littéral sous sa forme originale. Représentez clairement les deux fiches sœurs de manière séparée et structurée en utilisant une ségrégation visuelle claire, exemple :

==================================================
              FICHE / FORMULAIRE 1 (GAUCHE)
==================================================
[Champs, lignes, cases à cocher, titres d'origine]

==================================================
              FICHE / FORMULAIRE 2 (DROITE)
==================================================
[Champs, lignes, cases à cocher, titres d'origine]

4. Veillez à restituer fidèlement TOUTES LES LIGNES À REMPLIR ainsi que leur structure (représentez-les par des pointillés "........." ou des lignes d'underscores "___________" comme dans le document source).
5. Répondez directement avec le texte formaté ultra-structurel reconstruit. N'ajoutez aucun blabla ni de texte d'introduction/outro.`
    };

    const modelsToTry = ["gemini-2.5-flash", "gemini-flash-latest"];
    let lastError: any = null;
    let extractedText = "";

    for (const modelName of modelsToTry) {
      try {
        console.log(`[Gemini API] Extraction vision avec le modèle : ${modelName}`);
        const result = await ai.models.generateContent({
          model: modelName,
          contents: [imagePart, textPart],
        });
        extractedText = result.text || "";
        if (extractedText) {
          console.log(`[Gemini API] Succès d'extraction avec le modèle: ${modelName}`);
          break;
        }
      } catch (err: any) {
        lastError = err;
        console.warn(`[Gemini API] Échec avec ${modelName}:`, err.message || err);
      }
    }

    if (!extractedText) {
      throw new Error(lastError?.message || lastError || "Tous les modèles de vision ont échoué ou sont actuellement surchargés.");
    }

    return res.json({ text: extractedText });

  } catch (err: any) {
    console.error("Gemini Multimodal Vision Analysis Failed:", err);
    return res.status(500).json({ error: "Échec de l'analyse visuelle IA : " + err.message });
  }
});

export default router;
