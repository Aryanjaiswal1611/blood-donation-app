/**
 * AI Chat Assistant Service for Blood Donation Platform
 * Implements FAQ system, eligibility guidance, and multilingual support
 * Requirements: 5.2, 5.6
 */

export interface ChatAssistantQuery {
  question: string;
  language?: string;
  userContext?: {
    isNewUser?: boolean;
    isDonor?: boolean;
    isSeeker?: boolean;
    bloodGroup?: string;
    lastDonationDate?: Date;
    location?: string;
  };
}

export interface ChatAssistantResponse {
  answer: string;
  category:
    | 'eligibility'
    | 'safety'
    | 'process'
    | 'general'
    | 'emergency'
    | 'technical';
  confidence: number; // 0-1
  relatedQuestions: string[];
  sources?: string[];
  language: string;
  contextualTips?: string[];
}

export interface FAQEntry {
  id: string;
  question: string;
  answer: string;
  category: string;
  keywords: string[];
  languages: Record<string, { question: string; answer: string }>;
  priority: number;
}

export class AIChatAssistantService {
  private faqDatabase: FAQEntry[];
  private readonly SUPPORTED_LANGUAGES = ['en', 'es', 'fr', 'hi', 'ar', 'zh'];
  private readonly DEFAULT_LANGUAGE = 'en';

  constructor() {
    this.faqDatabase = this.initializeFAQDatabase();
  }

  /**
   * Main method to get AI assistant response
   * Implements Requirements 5.2: provide accurate information about donation eligibility and safety
   */
  async getAssistantResponse(
    query: ChatAssistantQuery
  ): Promise<ChatAssistantResponse> {
    try {
      const language = this.validateLanguage(query.language);

      // Analyze the question
      const category = this.categorizeQuestion(query.question);

      // Find matching FAQ entries
      const matchedFAQs = this.findMatchingFAQs(query.question, language);

      // Generate response
      let answer: string;
      let confidence: number;
      let sources: string[] = [];

      if (matchedFAQs.length > 0 && matchedFAQs[0].confidence > 0.7) {
        // Use FAQ answer
        const bestMatch = matchedFAQs[0];
        answer = this.getLocalizedAnswer(bestMatch.faq, language);
        confidence = bestMatch.confidence;
        sources = [`FAQ: ${bestMatch.faq.id}`];
      } else {
        // Generate contextual answer
        const contextualResponse = this.generateContextualAnswer(
          query.question,
          category,
          query.userContext,
          language
        );
        answer = contextualResponse.answer;
        confidence = contextualResponse.confidence;
      }

      // Add context-aware tips for new users
      const contextualTips = query.userContext?.isNewUser
        ? this.getNewUserTips(category, language)
        : undefined;

      // Get related questions
      const relatedQuestions = this.getRelatedQuestions(
        category,
        language,
        query.question
      );

      return {
        answer,
        category,
        confidence,
        relatedQuestions,
        sources,
        language,
        contextualTips: contextualTips || [],
      };
    } catch (error) {
      console.error('Error getting assistant response:', error);
      throw new Error('Failed to get AI assistant response');
    }
  }

  /**
   * Initialize FAQ database with multilingual support
   * Implements Requirements 5.6: multilingual support for common queries
   */
  private initializeFAQDatabase(): FAQEntry[] {
    return [
      // Eligibility FAQs
      {
        id: 'eligibility-age',
        question: 'What is the minimum age to donate blood?',
        answer:
          'You must be at least 17 years old to donate blood (16 with parental consent in some regions). There is typically no upper age limit as long as you are in good health.',
        category: 'eligibility',
        keywords: ['age', 'old', 'young', 'minimum', 'years', 'teenager'],
        priority: 10,
        languages: {
          es: {
            question: '¿Cuál es la edad mínima para donar sangre?',
            answer:
              'Debes tener al menos 17 años para donar sangre (16 con consentimiento parental en algunas regiones). Típicamente no hay límite de edad superior siempre que estés en buena salud.',
          },
          fr: {
            question: "Quel est l'âge minimum pour donner du sang?",
            answer:
              "Vous devez avoir au moins 17 ans pour donner du sang (16 avec le consentement parental dans certaines régions). Il n'y a généralement pas de limite d'âge supérieure tant que vous êtes en bonne santé.",
          },
          hi: {
            question: 'रक्तदान के लिए न्यूनतम आयु क्या है?',
            answer:
              'रक्तदान के लिए आपकी आयु कम से कम 17 वर्ष होनी चाहिए (कुछ क्षेत्रों में माता-पिता की सहमति से 16)। जब तक आप स्वस्थ हैं, आमतौर पर कोई ऊपरी आयु सीमा नहीं है।',
          },
        },
      },
      {
        id: 'eligibility-weight',
        question: 'What is the minimum weight requirement for blood donation?',
        answer:
          'You must weigh at least 110 pounds (50 kg) to donate blood. This ensures your body can safely handle the blood volume loss.',
        category: 'eligibility',
        keywords: ['weight', 'pounds', 'kg', 'minimum', 'heavy', 'light'],
        priority: 9,
        languages: {
          es: {
            question: '¿Cuál es el requisito de peso mínimo para donar sangre?',
            answer:
              'Debes pesar al menos 110 libras (50 kg) para donar sangre. Esto asegura que tu cuerpo pueda manejar de manera segura la pérdida de volumen sanguíneo.',
          },
          fr: {
            question: 'Quel est le poids minimum requis pour donner du sang?',
            answer:
              'Vous devez peser au moins 110 livres (50 kg) pour donner du sang. Cela garantit que votre corps peut gérer en toute sécurité la perte de volume sanguin.',
          },
          hi: {
            question: 'रक्तदान के लिए न्यूनतम वजन की आवश्यकता क्या है?',
            answer:
              'रक्तदान के लिए आपका वजन कम से कम 110 पाउंड (50 किलो) होना चाहिए। यह सुनिश्चित करता है कि आपका शरीर रक्त की मात्रा के नुकसान को सुरक्षित रूप से संभाल सकता है।',
          },
        },
      },
      {
        id: 'eligibility-frequency',
        question: 'How often can I donate blood?',
        answer:
          'You can donate whole blood every 56 days (8 weeks). For platelet donations, you can donate every 7 days, up to 24 times per year. Your body needs time to replenish the donated blood cells.',
        category: 'eligibility',
        keywords: [
          'often',
          'frequency',
          'how many',
          'times',
          'wait',
          'again',
          'cooldown',
        ],
        priority: 10,
        languages: {
          es: {
            question: '¿Con qué frecuencia puedo donar sangre?',
            answer:
              'Puedes donar sangre completa cada 56 días (8 semanas). Para donaciones de plaquetas, puedes donar cada 7 días, hasta 24 veces al año. Tu cuerpo necesita tiempo para reponer las células sanguíneas donadas.',
          },
          fr: {
            question: 'À quelle fréquence puis-je donner du sang?',
            answer:
              "Vous pouvez donner du sang total tous les 56 jours (8 semaines). Pour les dons de plaquettes, vous pouvez donner tous les 7 jours, jusqu'à 24 fois par an. Votre corps a besoin de temps pour reconstituer les cellules sanguines données.",
          },
          hi: {
            question: 'मैं कितनी बार रक्तदान कर सकता हूं?',
            answer:
              'आप हर 56 दिनों (8 सप्ताह) में पूर्ण रक्त दान कर सकते हैं। प्लेटलेट दान के लिए, आप हर 7 दिनों में, साल में 24 बार तक दान कर सकते हैं। आपके शरीर को दान किए गए रक्त कोशिकाओं को फिर से भरने के लिए समय चाहिए।',
          },
        },
      },
      {
        id: 'eligibility-health',
        question: 'What health conditions prevent me from donating blood?',
        answer:
          'You cannot donate if you have active infections, certain chronic diseases (uncontrolled diabetes, heart disease), recent tattoos/piercings (within 3 months), or are taking certain medications. Always consult with medical staff before donating.',
        category: 'eligibility',
        keywords: [
          'health',
          'disease',
          'sick',
          'illness',
          'condition',
          'medication',
          'tattoo',
          'piercing',
        ],
        priority: 9,
        languages: {
          es: {
            question: '¿Qué condiciones de salud me impiden donar sangre?',
            answer:
              'No puedes donar si tienes infecciones activas, ciertas enfermedades crónicas (diabetes no controlada, enfermedad cardíaca), tatuajes/perforaciones recientes (dentro de 3 meses), o estás tomando ciertos medicamentos. Siempre consulta con el personal médico antes de donar.',
          },
          fr: {
            question:
              "Quelles conditions de santé m'empêchent de donner du sang?",
            answer:
              'Vous ne pouvez pas donner si vous avez des infections actives, certaines maladies chroniques (diabète non contrôlé, maladie cardiaque), des tatouages/piercings récents (dans les 3 mois), ou si vous prenez certains médicaments. Consultez toujours le personnel médical avant de donner.',
          },
          hi: {
            question:
              'कौन सी स्वास्थ्य स्थितियां मुझे रक्तदान करने से रोकती हैं?',
            answer:
              'यदि आपको सक्रिय संक्रमण, कुछ पुरानी बीमारियां (अनियंत्रित मधुमेह, हृदय रोग), हाल के टैटू/पियर्सिंग (3 महीने के भीतर), या कुछ दवाएं ले रहे हैं तो आप दान नहीं कर सकते। दान करने से पहले हमेशा चिकित्सा कर्मचारियों से परामर्श करें।',
          },
        },
      },
      // Safety FAQs
      {
        id: 'safety-process',
        question: 'Is blood donation safe?',
        answer:
          'Yes, blood donation is very safe. All equipment is sterile and used only once. You cannot get infections from donating blood. Medical professionals monitor you throughout the process.',
        category: 'safety',
        keywords: [
          'safe',
          'safety',
          'risk',
          'dangerous',
          'infection',
          'disease',
          'sterile',
        ],
        priority: 10,
        languages: {
          es: {
            question: '¿Es segura la donación de sangre?',
            answer:
              'Sí, la donación de sangre es muy segura. Todo el equipo es estéril y se usa solo una vez. No puedes contraer infecciones al donar sangre. Los profesionales médicos te monitorean durante todo el proceso.',
          },
          fr: {
            question: 'Le don de sang est-il sûr?',
            answer:
              "Oui, le don de sang est très sûr. Tout l'équipement est stérile et utilisé une seule fois. Vous ne pouvez pas contracter d'infections en donnant du sang. Les professionnels de la santé vous surveillent tout au long du processus.",
          },
          hi: {
            question: 'क्या रक्तदान सुरक्षित है?',
            answer:
              'हां, रक्तदान बहुत सुरक्षित है। सभी उपकरण बाँझ हैं और केवल एक बार उपयोग किए जाते हैं। रक्तदान करने से आपको संक्रमण नहीं हो सकता। चिकित्सा पेशेवर पूरी प्रक्रिया के दौरान आपकी निगरानी करते हैं।',
          },
        },
      },
      {
        id: 'safety-side-effects',
        question: 'What are the side effects of blood donation?',
        answer:
          'Most people feel fine after donating. Some may experience mild dizziness, fatigue, or bruising at the needle site. These are temporary. Drink plenty of fluids and rest if needed. Serious side effects are very rare.',
        category: 'safety',
        keywords: [
          'side effects',
          'feel',
          'dizzy',
          'tired',
          'fatigue',
          'bruise',
          'pain',
          'after',
        ],
        priority: 9,
        languages: {
          es: {
            question:
              '¿Cuáles son los efectos secundarios de la donación de sangre?',
            answer:
              'La mayoría de las personas se sienten bien después de donar. Algunos pueden experimentar mareos leves, fatiga o moretones en el sitio de la aguja. Estos son temporales. Bebe muchos líquidos y descansa si es necesario. Los efectos secundarios graves son muy raros.',
          },
          fr: {
            question: 'Quels sont les effets secondaires du don de sang?',
            answer:
              "La plupart des gens se sentent bien après avoir donné. Certains peuvent ressentir des étourdissements légers, de la fatigue ou des ecchymoses au site de l'aiguille. Ceux-ci sont temporaires. Buvez beaucoup de liquides et reposez-vous si nécessaire. Les effets secondaires graves sont très rares.",
          },
          hi: {
            question: 'रक्तदान के दुष्प्रभाव क्या हैं?',
            answer:
              'अधिकांश लोग दान करने के बाद ठीक महसूस करते हैं। कुछ को हल्का चक्कर, थकान, या सुई की जगह पर चोट का अनुभव हो सकता है। ये अस्थायी हैं। बहुत सारे तरल पदार्थ पिएं और यदि आवश्यक हो तो आराम करें। गंभीर दुष्प्रभाव बहुत दुर्लभ हैं।',
          },
        },
      },
      // Process FAQs
      {
        id: 'process-duration',
        question: 'How long does blood donation take?',
        answer:
          'The entire process takes about 45-60 minutes, including registration, health screening, and refreshments. The actual blood collection takes only 8-10 minutes.',
        category: 'process',
        keywords: [
          'long',
          'time',
          'duration',
          'how much',
          'minutes',
          'hours',
          'quick',
        ],
        priority: 8,
        languages: {
          es: {
            question: '¿Cuánto tiempo toma la donación de sangre?',
            answer:
              'Todo el proceso toma alrededor de 45-60 minutos, incluyendo registro, evaluación de salud y refrigerios. La recolección de sangre real toma solo 8-10 minutos.',
          },
          fr: {
            question: 'Combien de temps prend le don de sang?',
            answer:
              "L'ensemble du processus prend environ 45 à 60 minutes, y compris l'inscription, le dépistage de santé et les rafraîchissements. La collecte de sang réelle ne prend que 8 à 10 minutes.",
          },
          hi: {
            question: 'रक्तदान में कितना समय लगता है?',
            answer:
              'पूरी प्रक्रिया में लगभग 45-60 मिनट लगते हैं, जिसमें पंजीकरण, स्वास्थ्य जांच और जलपान शामिल है। वास्तविक रक्त संग्रह में केवल 8-10 मिनट लगते हैं।',
          },
        },
      },
      {
        id: 'process-preparation',
        question: 'How should I prepare for blood donation?',
        answer:
          "Eat a healthy meal and drink plenty of water before donating. Avoid fatty foods. Get a good night's sleep. Bring a valid ID. Wear comfortable clothing with sleeves that can be rolled up.",
        category: 'process',
        keywords: [
          'prepare',
          'preparation',
          'before',
          'eat',
          'drink',
          'food',
          'ready',
        ],
        priority: 9,
        languages: {
          es: {
            question: '¿Cómo debo prepararme para la donación de sangre?',
            answer:
              'Come una comida saludable y bebe mucha agua antes de donar. Evita alimentos grasos. Duerme bien por la noche. Trae una identificación válida. Usa ropa cómoda con mangas que se puedan enrollar.',
          },
          fr: {
            question: 'Comment dois-je me préparer pour le don de sang?',
            answer:
              "Mangez un repas sain et buvez beaucoup d'eau avant de donner. Évitez les aliments gras. Dormez bien la nuit. Apportez une pièce d'identité valide. Portez des vêtements confortables avec des manches qui peuvent être retroussées.",
          },
          hi: {
            question: 'मुझे रक्तदान के लिए कैसे तैयारी करनी चाहिए?',
            answer:
              'दान करने से पहले एक स्वस्थ भोजन करें और बहुत सारा पानी पिएं। वसायुक्त खाद्य पदार्थों से बचें। रात को अच्छी नींद लें। एक वैध आईडी लाएं। आरामदायक कपड़े पहनें जिनकी आस्तीनें ऊपर की जा सकें।',
          },
        },
      },
      {
        id: 'process-after-care',
        question: 'What should I do after donating blood?',
        answer:
          'Rest for 10-15 minutes and have refreshments. Drink extra fluids for the next 24 hours. Avoid strenuous exercise for 24 hours. Keep the bandage on for a few hours. If you feel dizzy, sit or lie down immediately.',
        category: 'process',
        keywords: [
          'after',
          'post',
          'care',
          'rest',
          'recovery',
          'what to do',
          'afterwards',
        ],
        priority: 8,
        languages: {
          es: {
            question: '¿Qué debo hacer después de donar sangre?',
            answer:
              'Descansa durante 10-15 minutos y toma refrigerios. Bebe líquidos adicionales durante las próximas 24 horas. Evita el ejercicio extenuante durante 24 horas. Mantén el vendaje puesto durante unas horas. Si te sientes mareado, siéntate o acuéstate inmediatamente.',
          },
          fr: {
            question: 'Que dois-je faire après avoir donné du sang?',
            answer:
              "Reposez-vous pendant 10 à 15 minutes et prenez des rafraîchissements. Buvez des liquides supplémentaires pendant les 24 heures suivantes. Évitez l'exercice intense pendant 24 heures. Gardez le pansement pendant quelques heures. Si vous vous sentez étourdi, asseyez-vous ou allongez-vous immédiatement.",
          },
          hi: {
            question: 'रक्तदान के बाद मुझे क्या करना चाहिए?',
            answer:
              '10-15 मिनट आराम करें और जलपान करें। अगले 24 घंटों के लिए अतिरिक्त तरल पदार्थ पिएं। 24 घंटों के लिए कठिन व्यायाम से बचें। कुछ घंटों के लिए पट्टी लगाए रखें। यदि आपको चक्कर आता है, तो तुरंत बैठ जाएं या लेट जाएं।',
          },
        },
      },
      // General FAQs
      {
        id: 'general-blood-types',
        question: 'What blood types can I donate to?',
        answer:
          'O- is the universal donor (can donate to all types). O+ can donate to all positive types. A- can donate to A and AB (both + and -). A+ can donate to A+ and AB+. B- can donate to B and AB (both + and -). B+ can donate to B+ and AB+. AB- can donate to AB- and AB+. AB+ can only donate to AB+.',
        category: 'general',
        keywords: [
          'blood type',
          'compatible',
          'universal',
          'donate to',
          'recipient',
          'match',
        ],
        priority: 9,
        languages: {
          es: {
            question: '¿A qué tipos de sangre puedo donar?',
            answer:
              'O- es el donante universal (puede donar a todos los tipos). O+ puede donar a todos los tipos positivos. A- puede donar a A y AB (tanto + como -). A+ puede donar a A+ y AB+. B- puede donar a B y AB (tanto + como -). B+ puede donar a B+ y AB+. AB- puede donar a AB- y AB+. AB+ solo puede donar a AB+.',
          },
          fr: {
            question: 'À quels groupes sanguins puis-je donner?',
            answer:
              "O- est le donneur universel (peut donner à tous les types). O+ peut donner à tous les types positifs. A- peut donner à A et AB (+ et -). A+ peut donner à A+ et AB+. B- peut donner à B et AB (+ et -). B+ peut donner à B+ et AB+. AB- peut donner à AB- et AB+. AB+ ne peut donner qu'à AB+.",
          },
          hi: {
            question: 'मैं किन रक्त प्रकारों को दान कर सकता हूं?',
            answer:
              'O- सार्वभौमिक दाता है (सभी प्रकारों को दान कर सकता है)। O+ सभी सकारात्मक प्रकारों को दान कर सकता है। A- A और AB (दोनों + और -) को दान कर सकता है। A+ A+ और AB+ को दान कर सकता है। B- B और AB (दोनों + और -) को दान कर सकता है। B+ B+ और AB+ को दान कर सकता है। AB- AB- और AB+ को दान कर सकता है। AB+ केवल AB+ को दान कर सकता है।',
          },
        },
      },
      {
        id: 'general-why-donate',
        question: 'Why is blood donation important?',
        answer:
          'Blood cannot be manufactured - it can only come from donors. Every 2 seconds, someone needs blood. One donation can save up to 3 lives. Blood is needed for surgeries, cancer treatment, chronic illnesses, and traumatic injuries.',
        category: 'general',
        keywords: [
          'why',
          'important',
          'help',
          'save lives',
          'need',
          'purpose',
          'benefit',
        ],
        priority: 7,
        languages: {
          es: {
            question: '¿Por qué es importante la donación de sangre?',
            answer:
              'La sangre no se puede fabricar, solo puede provenir de donantes. Cada 2 segundos, alguien necesita sangre. Una donación puede salvar hasta 3 vidas. La sangre es necesaria para cirugías, tratamiento del cáncer, enfermedades crónicas y lesiones traumáticas.',
          },
          fr: {
            question: 'Pourquoi le don de sang est-il important?',
            answer:
              "Le sang ne peut pas être fabriqué - il ne peut provenir que de donneurs. Toutes les 2 secondes, quelqu'un a besoin de sang. Un don peut sauver jusqu'à 3 vies. Le sang est nécessaire pour les chirurgies, le traitement du cancer, les maladies chroniques et les blessures traumatiques.",
          },
          hi: {
            question: 'रक्तदान क्यों महत्वपूर्ण है?',
            answer:
              'रक्त का निर्माण नहीं किया जा सकता - यह केवल दाताओं से आ सकता है। हर 2 सेकंड में, किसी को रक्त की आवश्यकता होती है। एक दान 3 जीवन तक बचा सकता है। सर्जरी, कैंसर उपचार, पुरानी बीमारियों और दर्दनाक चोटों के लिए रक्त की आवश्यकता होती है।',
          },
        },
      },
      // Emergency FAQs
      {
        id: 'emergency-urgent',
        question: 'How do I respond to an emergency blood request?',
        answer:
          'If you receive an emergency request and are available, respond immediately through the app. Check the location and urgency details. Contact the seeker directly through chat. If you cannot help, try to share the request with other potential donors.',
        category: 'emergency',
        keywords: [
          'emergency',
          'urgent',
          'respond',
          'help',
          'immediate',
          'critical',
        ],
        priority: 10,
        languages: {
          es: {
            question: '¿Cómo respondo a una solicitud de sangre de emergencia?',
            answer:
              'Si recibes una solicitud de emergencia y estás disponible, responde inmediatamente a través de la aplicación. Verifica la ubicación y los detalles de urgencia. Contacta al solicitante directamente a través del chat. Si no puedes ayudar, intenta compartir la solicitud con otros donantes potenciales.',
          },
          fr: {
            question: "Comment répondre à une demande de sang d'urgence?",
            answer:
              "Si vous recevez une demande d'urgence et que vous êtes disponible, répondez immédiatement via l'application. Vérifiez l'emplacement et les détails d'urgence. Contactez le demandeur directement par chat. Si vous ne pouvez pas aider, essayez de partager la demande avec d'autres donneurs potentiels.",
          },
          hi: {
            question: 'मैं आपातकालीन रक्त अनुरोध का जवाब कैसे दूं?',
            answer:
              'यदि आपको एक आपातकालीन अनुरोध मिलता है और आप उपलब्ध हैं, तो ऐप के माध्यम से तुरंत जवाब दें। स्थान और तात्कालिकता विवरण की जांच करें। चैट के माध्यम से सीधे अनुरोधकर्ता से संपर्क करें। यदि आप मदद नहीं कर सकते, तो अन्य संभावित दाताओं के साथ अनुरोध साझा करने का प्रयास करें।',
          },
        },
      },
      // Technical FAQs
      {
        id: 'technical-platform',
        question: 'How does this platform work?',
        answer:
          'This platform connects blood donors with people who need blood. Seekers post requests, and our AI matches them with compatible donors nearby. You can chat securely, coordinate donation logistics, and track your donation history.',
        category: 'technical',
        keywords: [
          'platform',
          'app',
          'work',
          'how',
          'use',
          'feature',
          'function',
        ],
        priority: 7,
        languages: {
          es: {
            question: '¿Cómo funciona esta plataforma?',
            answer:
              'Esta plataforma conecta a donantes de sangre con personas que necesitan sangre. Los solicitantes publican solicitudes, y nuestra IA los empareja con donantes compatibles cercanos. Puedes chatear de forma segura, coordinar la logística de donación y rastrear tu historial de donaciones.',
          },
          fr: {
            question: 'Comment fonctionne cette plateforme?',
            answer:
              'Cette plateforme connecte les donneurs de sang avec les personnes qui ont besoin de sang. Les demandeurs publient des demandes, et notre IA les associe à des donneurs compatibles à proximité. Vous pouvez discuter en toute sécurité, coordonner la logistique des dons et suivre votre historique de dons.',
          },
          hi: {
            question: 'यह प्लेटफ़ॉर्म कैसे काम करता है?',
            answer:
              'यह प्लेटफ़ॉर्म रक्तदाताओं को उन लोगों से जोड़ता है जिन्हें रक्त की आवश्यकता है। अनुरोधकर्ता अनुरोध पोस्ट करते हैं, और हमारा AI उन्हें पास के संगत दाताओं से मिलाता है। आप सुरक्षित रूप से चैट कर सकते हैं, दान रसद का समन्वय कर सकते हैं, और अपने दान इतिहास को ट्रैक कर सकते हैं।',
          },
        },
      },
    ];
  }

  /**
   * Validate and normalize language code
   */
  private validateLanguage(language?: string): string {
    if (!language) return this.DEFAULT_LANGUAGE;

    const normalizedLang = language.toLowerCase().substring(0, 2);
    return this.SUPPORTED_LANGUAGES.includes(normalizedLang)
      ? normalizedLang
      : this.DEFAULT_LANGUAGE;
  }

  /**
   * Categorize question based on keywords
   */
  private categorizeQuestion(
    question: string
  ): ChatAssistantResponse['category'] {
    const lowerQuestion = question.toLowerCase();

    if (
      this.containsKeywords(lowerQuestion, [
        'eligible',
        'can i',
        'allowed',
        'qualify',
        'age',
        'weight',
      ])
    ) {
      return 'eligibility';
    }
    if (
      this.containsKeywords(lowerQuestion, [
        'safe',
        'risk',
        'danger',
        'side effect',
        'pain',
        'hurt',
      ])
    ) {
      return 'safety';
    }
    if (
      this.containsKeywords(lowerQuestion, [
        'how',
        'process',
        'procedure',
        'prepare',
        'after',
        'before',
        'during',
      ])
    ) {
      return 'process';
    }
    if (
      this.containsKeywords(lowerQuestion, [
        'emergency',
        'urgent',
        'critical',
        'immediate',
        'asap',
      ])
    ) {
      return 'emergency';
    }
    if (
      this.containsKeywords(lowerQuestion, [
        'platform',
        'app',
        'use',
        'feature',
        'work',
        'technical',
      ])
    ) {
      return 'technical';
    }

    return 'general';
  }

  /**
   * Find matching FAQ entries with confidence scoring
   */
  private findMatchingFAQs(
    question: string,
    language: string
  ): Array<{ faq: FAQEntry; confidence: number }> {
    const lowerQuestion = question.toLowerCase();
    const matches: Array<{ faq: FAQEntry; confidence: number }> = [];

    for (const faq of this.faqDatabase) {
      let confidence = 0;

      // Check question similarity
      const faqQuestion =
        language === 'en'
          ? faq.question.toLowerCase()
          : (faq.languages[language]?.question || faq.question).toLowerCase();

      // Exact match
      if (lowerQuestion === faqQuestion) {
        confidence = 1.0;
      }
      // Contains full FAQ question
      else if (
        lowerQuestion.includes(faqQuestion) ||
        faqQuestion.includes(lowerQuestion)
      ) {
        confidence = 0.9;
      }
      // Keyword matching
      else {
        const matchedKeywords = faq.keywords.filter(keyword =>
          lowerQuestion.includes(keyword.toLowerCase())
        );

        if (matchedKeywords.length > 0) {
          confidence = Math.min(0.85, 0.5 + matchedKeywords.length * 0.1);
        }
      }

      // Boost confidence based on priority
      if (confidence > 0) {
        confidence = Math.min(1.0, confidence + faq.priority * 0.01);
        matches.push({ faq, confidence });
      }
    }

    // Sort by confidence (highest first)
    return matches.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Get localized answer from FAQ entry
   */
  private getLocalizedAnswer(faq: FAQEntry, language: string): string {
    if (language === 'en') {
      return faq.answer;
    }

    return faq.languages[language]?.answer || faq.answer;
  }

  /**
   * Generate contextual answer when no FAQ match is found
   */
  private generateContextualAnswer(
    question: string,
    category: ChatAssistantResponse['category'],
    userContext?: ChatAssistantQuery['userContext'],
    language: string = 'en'
  ): { answer: string; confidence: number } {
    const lowerQuestion = question.toLowerCase();

    // Context-aware responses based on user profile
    if (
      userContext?.isDonor &&
      this.containsKeywords(lowerQuestion, ['when', 'next', 'again', 'donate'])
    ) {
      if (userContext.lastDonationDate) {
        const daysSince = Math.floor(
          (Date.now() - userContext.lastDonationDate.getTime()) /
            (1000 * 60 * 60 * 24)
        );
        const daysUntilEligible = Math.max(0, 56 - daysSince);

        if (daysUntilEligible === 0) {
          return {
            answer: this.translate(
              'You are eligible to donate blood now! Your last donation was over 56 days ago. Make sure you feel healthy and well-rested before donating.',
              language
            ),
            confidence: 0.9,
          };
        } else {
          return {
            answer: this.translate(
              `You can donate again in ${daysUntilEligible} days. Your last donation was ${daysSince} days ago. The standard waiting period is 56 days to allow your body to fully recover.`,
              language
            ),
            confidence: 0.9,
          };
        }
      }
    }

    // Blood group specific information
    if (
      userContext?.bloodGroup &&
      this.containsKeywords(lowerQuestion, [
        'who',
        'donate to',
        'compatible',
        'recipient',
      ])
    ) {
      const compatibility = this.getBloodGroupCompatibility(
        userContext.bloodGroup
      );
      return {
        answer: this.translate(
          `As a ${userContext.bloodGroup} donor, you can donate to: ${compatibility.canDonateTo.join(', ')}. ${compatibility.note}`,
          language
        ),
        confidence: 0.85,
      };
    }

    // Location-based responses
    if (
      userContext?.location &&
      this.containsKeywords(lowerQuestion, [
        'where',
        'location',
        'nearby',
        'find',
      ])
    ) {
      return {
        answer: this.translate(
          `Based on your location in ${userContext.location}, you can find blood donation opportunities through this platform. We'll match you with seekers within your preferred distance range.`,
          language
        ),
        confidence: 0.75,
      };
    }

    // Default category-based responses
    return this.getDefaultCategoryResponse(category, language);
  }

  /**
   * Get blood group compatibility information
   */
  private getBloodGroupCompatibility(bloodGroup: string): {
    canDonateTo: string[];
    note: string;
  } {
    const compatibilityMap: Record<
      string,
      { canDonateTo: string[]; note: string }
    > = {
      'O-': {
        canDonateTo: ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
        note: 'You are a universal donor! Your blood can help anyone.',
      },
      'O+': {
        canDonateTo: ['O+', 'A+', 'B+', 'AB+'],
        note: 'You can donate to all positive blood types.',
      },
      'A-': {
        canDonateTo: ['A-', 'A+', 'AB-', 'AB+'],
        note: 'You can donate to A and AB blood types.',
      },
      'A+': {
        canDonateTo: ['A+', 'AB+'],
        note: 'You can donate to A+ and AB+ recipients.',
      },
      'B-': {
        canDonateTo: ['B-', 'B+', 'AB-', 'AB+'],
        note: 'You can donate to B and AB blood types.',
      },
      'B+': {
        canDonateTo: ['B+', 'AB+'],
        note: 'You can donate to B+ and AB+ recipients.',
      },
      'AB-': {
        canDonateTo: ['AB-', 'AB+'],
        note: 'You can donate to AB blood types.',
      },
      'AB+': {
        canDonateTo: ['AB+'],
        note: 'You can donate to AB+ recipients. You are a universal recipient!',
      },
    };

    return (
      compatibilityMap[bloodGroup] || {
        canDonateTo: ['Please verify your blood group'],
        note: 'Blood group compatibility depends on ABO and Rh factors.',
      }
    );
  }

  /**
   * Get default response for category
   */
  private getDefaultCategoryResponse(
    category: ChatAssistantResponse['category'],
    language: string
  ): { answer: string; confidence: number } {
    const responses: Record<string, string> = {
      eligibility:
        'To be eligible for blood donation, you must be at least 17 years old, weigh at least 110 pounds, and be in good health. Specific conditions may affect eligibility - please consult with medical staff.',
      safety:
        'Blood donation is very safe. All equipment is sterile and single-use. Medical professionals monitor you throughout the process. Most people experience no side effects.',
      process:
        "The blood donation process takes about 45-60 minutes total, with the actual donation taking only 8-10 minutes. You'll go through registration, health screening, donation, and refreshments.",
      emergency:
        "For emergency blood requests, respond quickly through the app if you're available. Check the location and urgency details, and contact the seeker directly through our secure chat.",
      technical:
        'This platform uses AI to match blood donors with seekers based on blood type, location, and availability. You can communicate securely and track your donation history.',
      general:
        'Blood donation saves lives. One donation can help up to 3 people. The process is safe, quick, and makes a real difference in your community.',
    };

    return {
      answer: this.translate(
        responses[category] || responses.general,
        language
      ),
      confidence: 0.6,
    };
  }

  /**
   * Get context-aware tips for new users
   * Implements context-aware assistance for new users
   */
  private getNewUserTips(
    category: ChatAssistantResponse['category'],
    language: string
  ): string[] {
    const tipsByCategory: Record<string, string[]> = {
      eligibility: [
        'Complete your profile with accurate health information',
        'Update your availability status regularly',
        'Set your preferred donation radius',
      ],
      safety: [
        'Read the safety guidelines before your first donation',
        'Always inform medical staff of any health changes',
        'Keep your medical clearance up to date',
      ],
      process: [
        'Watch the tutorial video for first-time donors',
        'Bring a valid ID to your first donation',
        'Allow extra time for your first visit',
      ],
      emergency: [
        'Enable emergency notifications to help in critical situations',
        'Set up your notification preferences',
        'Keep your location updated for accurate matching',
      ],
      technical: [
        'Complete the platform tutorial',
        'Explore the dashboard features',
        'Set up your communication preferences',
      ],
      general: [
        'Join the community of life-savers',
        'Track your donation impact',
        'Share your donation journey',
      ],
    };

    const tips = tipsByCategory[category] || tipsByCategory.general;
    return tips.map(tip => this.translate(tip, language));
  }

  /**
   * Get related questions based on category
   */
  private getRelatedQuestions(
    category: ChatAssistantResponse['category'],
    language: string,
    currentQuestion: string
  ): string[] {
    // Find FAQs in the same category
    const relatedFAQs = this.faqDatabase
      .filter(faq => faq.category === category)
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 5);

    // Get localized questions
    const questions = relatedFAQs.map(faq => {
      if (language === 'en') {
        return faq.question;
      }
      return faq.languages[language]?.question || faq.question;
    });

    // Filter out the current question
    return questions
      .filter(q => q.toLowerCase() !== currentQuestion.toLowerCase())
      .slice(0, 3);
  }

  /**
   * Simple translation helper (in production, use a proper translation service)
   */
  private translate(text: string, language: string): string {
    if (language === 'en') return text;

    // Basic translations for common phrases
    const translations: Record<string, Record<string, string>> = {
      es: {
        'You are eligible to donate blood now!':
          '¡Eres elegible para donar sangre ahora!',
        'You can donate again in': 'Puedes donar de nuevo en',
        days: 'días',
        'Your last donation was': 'Tu última donación fue hace',
        'days ago': 'días',
        'As a': 'Como',
        'donor, you can donate to:': 'donante, puedes donar a:',
        'Based on your location in': 'Según tu ubicación en',
        'Complete your profile with accurate health information':
          'Completa tu perfil con información de salud precisa',
        'Update your availability status regularly':
          'Actualiza tu estado de disponibilidad regularmente',
        'Set your preferred donation radius':
          'Establece tu radio de donación preferido',
      },
      fr: {
        'You are eligible to donate blood now!':
          'Vous êtes éligible pour donner du sang maintenant!',
        'You can donate again in': 'Vous pouvez donner à nouveau dans',
        days: 'jours',
        'Your last donation was': 'Votre dernier don était il y a',
        'days ago': 'jours',
        'As a': 'En tant que',
        'donor, you can donate to:': 'donneur, vous pouvez donner à:',
        'Based on your location in': 'Selon votre emplacement à',
        'Complete your profile with accurate health information':
          'Complétez votre profil avec des informations de santé précises',
        'Update your availability status regularly':
          'Mettez à jour votre statut de disponibilité régulièrement',
        'Set your preferred donation radius':
          'Définissez votre rayon de don préféré',
      },
      hi: {
        'You are eligible to donate blood now!':
          'आप अब रक्तदान के लिए पात्र हैं!',
        'You can donate again in': 'आप फिर से दान कर सकते हैं',
        days: 'दिनों में',
        'Your last donation was': 'आपका अंतिम दान था',
        'days ago': 'दिन पहले',
        'As a': 'एक',
        'donor, you can donate to:': 'दाता के रूप में, आप दान कर सकते हैं:',
        'Based on your location in': 'आपके स्थान के आधार पर',
        'Complete your profile with accurate health information':
          'सटीक स्वास्थ्य जानकारी के साथ अपनी प्रोफ़ाइल पूरी करें',
        'Update your availability status regularly':
          'नियमित रूप से अपनी उपलब्धता स्थिति अपडेट करें',
        'Set your preferred donation radius':
          'अपनी पसंदीदा दान त्रिज्या सेट करें',
      },
    };

    // Try to find translation
    if (translations[language] && translations[language][text]) {
      return translations[language][text];
    }

    // Return original text if no translation found
    return text;
  }

  /**
   * Helper method to check if text contains any of the keywords
   */
  private containsKeywords(text: string, keywords: string[]): boolean {
    return keywords.some(keyword => text.includes(keyword.toLowerCase()));
  }

  /**
   * Get FAQ by ID (useful for direct FAQ access)
   */
  getFAQById(id: string, _language: string = 'en'): FAQEntry | null {
    const faq = this.faqDatabase.find(f => f.id === id);
    return faq || null;
  }

  /**
   * Get all FAQs by category
   */
  getFAQsByCategory(category: string, _language: string = 'en'): FAQEntry[] {
    return this.faqDatabase
      .filter(faq => faq.category === category)
      .sort((a, b) => b.priority - a.priority);
  }

  /**
   * Get all supported languages
   */
  getSupportedLanguages(): string[] {
    return [...this.SUPPORTED_LANGUAGES];
  }

  /**
   * Search FAQs by keyword
   */
  searchFAQs(keyword: string, language: string = 'en'): FAQEntry[] {
    const lowerKeyword = keyword.toLowerCase();

    return this.faqDatabase
      .filter(faq => {
        const questionMatch =
          faq.question.toLowerCase().includes(lowerKeyword) ||
          (faq.languages[language]?.question || '')
            .toLowerCase()
            .includes(lowerKeyword);

        const keywordMatch = faq.keywords.some(k =>
          k.toLowerCase().includes(lowerKeyword)
        );

        return questionMatch || keywordMatch;
      })
      .sort((a, b) => b.priority - a.priority);
  }
}

export const aiChatAssistantService = new AIChatAssistantService();
