/**
 * AI Request Enhancement Service for Blood Donation Platform
 * Implements text analysis for blood request improvement suggestions
 * Requirements: 5.3
 */

import { BloodGroup } from '../models/DonorProfile';

export interface EnhancedRequest {
  originalText: string;
  enhancedText: string;
  urgencyLevel: 'low' | 'medium' | 'high' | 'emergency';
  suggestedImprovements: string[];
  clarityScore: number; // 0-100
  completenessScore: number; // 0-100
  overallScore: number; // 0-100
}

export interface RequestAnalysis {
  hasUrgencyIndicators: boolean;
  hasLocationInfo: boolean;
  hasPatientInfo: boolean;
  hasContactInfo: boolean;
  hasTimeframe: boolean;
  hasBloodGroupMention: boolean;
  hasUnitsNeeded: boolean;
  wordCount: number;
  sentimentScore: number; // -1 to 1, where 1 is most urgent/desperate
  readabilityScore: number; // 0-100
}

export interface UrgencyDetection {
  detectedLevel: 'low' | 'medium' | 'high' | 'emergency';
  confidence: number; // 0-1
  indicators: string[];
  reasoning: string;
}

export class AIRequestEnhancementService {
  private readonly EMERGENCY_KEYWORDS = [
    'emergency',
    'urgent',
    'critical',
    'immediate',
    'asap',
    'now',
    'dying',
    'life-threatening',
    'surgery',
    'operation',
    'accident',
    'trauma',
    'bleeding',
    'hemorrhage',
    'transfusion needed',
    'code red',
    'stat',
  ];

  private readonly HIGH_URGENCY_KEYWORDS = [
    'soon',
    'quickly',
    'fast',
    'rapid',
    'hospital',
    'patient',
    'medical',
    'doctor',
    'treatment',
    'procedure',
    'scheduled',
    'tomorrow',
    'today',
  ];

  private readonly MEDIUM_URGENCY_KEYWORDS = [
    'needed',
    'required',
    'help',
    'please',
    'looking for',
    'seeking',
    'this week',
    'few days',
    'upcoming',
    'planned',
  ];

  private readonly COMPLETENESS_INDICATORS = {
    location: [
      'hospital',
      'clinic',
      'medical center',
      'address',
      'city',
      'area',
      'near',
      'location',
    ],
    patient: [
      'patient',
      'age',
      'years old',
      'male',
      'female',
      'condition',
      'diagnosis',
    ],
    contact: ['contact', 'phone', 'call', 'reach', 'available', 'respond'],
    timeframe: [
      'today',
      'tomorrow',
      'this week',
      'next week',
      'by',
      'before',
      'after',
      'when',
    ],
    units: [
      'unit',
      'units',
      'bag',
      'bags',
      'pint',
      'pints',
      'ml',
      'liter',
      'bottle',
    ],
  };

  /**
   * Main method to enhance a blood request with AI analysis
   * Implements Requirements 5.3: suggest improvements for clarity and urgency communication
   */
  async enhanceRequest(
    originalText: string,
    context?: {
      bloodGroup?: BloodGroup;
      location?: string;
      patientAge?: number;
      unitsNeeded?: number;
    }
  ): Promise<EnhancedRequest> {
    try {
      // Analyze the original request
      const analysis = this.analyzeRequest(originalText);

      // Detect urgency level
      const urgencyDetection = this.detectUrgencyLevel(originalText, analysis);

      // Calculate scores
      const clarityScore = this.calculateClarityScore(analysis);
      const completenessScore = this.calculateCompletenessScore(
        analysis,
        context
      );
      const overallScore = Math.round((clarityScore + completenessScore) / 2);

      // Generate enhanced text
      const enhancedText = this.generateEnhancedText(
        originalText,
        analysis,
        urgencyDetection,
        context
      );

      // Generate improvement suggestions
      const suggestedImprovements = this.generateImprovementSuggestions(
        analysis,
        urgencyDetection,
        context
      );

      return {
        originalText,
        enhancedText,
        urgencyLevel: urgencyDetection.detectedLevel,
        suggestedImprovements,
        clarityScore,
        completenessScore,
        overallScore,
      };
    } catch (error) {
      console.error('Error enhancing request:', error);
      throw new Error('Failed to enhance blood request');
    }
  }

  /**
   * Analyze the request text for various indicators
   */
  private analyzeRequest(text: string): RequestAnalysis {
    const lowerText = text.toLowerCase();
    const words = text.split(/\s+/).filter(word => word.length > 0);

    return {
      hasUrgencyIndicators: this.hasUrgencyKeywords(lowerText),
      hasLocationInfo: this.hasKeywords(
        lowerText,
        this.COMPLETENESS_INDICATORS.location
      ),
      hasPatientInfo: this.hasKeywords(
        lowerText,
        this.COMPLETENESS_INDICATORS.patient
      ),
      hasContactInfo: this.hasKeywords(
        lowerText,
        this.COMPLETENESS_INDICATORS.contact
      ),
      hasTimeframe: this.hasKeywords(
        lowerText,
        this.COMPLETENESS_INDICATORS.timeframe
      ),
      hasBloodGroupMention: this.hasBloodGroupMention(lowerText),
      hasUnitsNeeded: this.hasKeywords(
        lowerText,
        this.COMPLETENESS_INDICATORS.units
      ),
      wordCount: words.length,
      sentimentScore: this.calculateSentimentScore(lowerText),
      readabilityScore: this.calculateReadabilityScore(text, words.length),
    };
  }

  /**
   * Detect urgency level based on text analysis
   */
  private detectUrgencyLevel(
    text: string,
    analysis: RequestAnalysis
  ): UrgencyDetection {
    const lowerText = text.toLowerCase();
    const indicators: string[] = [];
    let confidence = 0;
    let detectedLevel: 'low' | 'medium' | 'high' | 'emergency' = 'low';

    // Check for emergency indicators
    const emergencyMatches = this.EMERGENCY_KEYWORDS.filter(keyword =>
      lowerText.includes(keyword)
    );

    if (emergencyMatches.length > 0) {
      detectedLevel = 'emergency';
      confidence = Math.min(0.9, 0.6 + emergencyMatches.length * 0.1);
      indicators.push(...emergencyMatches);
    }
    // Check for high urgency indicators
    else if (this.hasKeywords(lowerText, this.HIGH_URGENCY_KEYWORDS)) {
      const highMatches = this.HIGH_URGENCY_KEYWORDS.filter(keyword =>
        lowerText.includes(keyword)
      );
      detectedLevel = 'high';
      confidence = Math.min(0.8, 0.5 + highMatches.length * 0.1);
      indicators.push(...highMatches);
    }
    // Check for medium urgency indicators
    else if (this.hasKeywords(lowerText, this.MEDIUM_URGENCY_KEYWORDS)) {
      const mediumMatches = this.MEDIUM_URGENCY_KEYWORDS.filter(keyword =>
        lowerText.includes(keyword)
      );
      detectedLevel = 'medium';
      confidence = Math.min(0.7, 0.4 + mediumMatches.length * 0.1);
      indicators.push(...mediumMatches);
    } else {
      detectedLevel = 'low';
      confidence = 0.6; // Default confidence for low urgency
    }

    // Adjust confidence based on sentiment and other factors
    if (analysis.sentimentScore > 0.5) {
      confidence = Math.min(1.0, confidence + 0.1);
    }

    if (analysis.hasTimeframe && detectedLevel !== 'emergency') {
      confidence = Math.min(1.0, confidence + 0.05);
    }

    const reasoning = this.generateUrgencyReasoning(
      detectedLevel,
      indicators,
      analysis
    );

    return {
      detectedLevel,
      confidence,
      indicators,
      reasoning,
    };
  }

  /**
   * Calculate clarity score based on text analysis
   */
  private calculateClarityScore(analysis: RequestAnalysis): number {
    let score = 50; // Base score

    // Word count scoring
    if (analysis.wordCount >= 20 && analysis.wordCount <= 100) {
      score += 20; // Optimal length
    } else if (analysis.wordCount >= 10 && analysis.wordCount < 20) {
      score += 10; // Acceptable but brief
    } else if (analysis.wordCount > 100) {
      score -= 10; // Too verbose
    } else {
      score -= 20; // Too brief
    }

    // Readability scoring
    score += Math.round(analysis.readabilityScore * 0.3);

    // Structure scoring
    if (analysis.hasTimeframe) score += 10;
    if (analysis.hasUrgencyIndicators) score += 10;
    if (analysis.hasPatientInfo) score += 5;

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Calculate completeness score based on available information
   */
  private calculateCompletenessScore(
    analysis: RequestAnalysis,
    context?: {
      bloodGroup?: BloodGroup;
      location?: string;
      patientAge?: number;
      unitsNeeded?: number;
    }
  ): number {
    let score = 0;
    let maxScore = 0;

    // Blood group information (20 points)
    maxScore += 20;
    if (context?.bloodGroup || analysis.hasBloodGroupMention) {
      score += 20;
    }

    // Location information (20 points)
    maxScore += 20;
    if (context?.location || analysis.hasLocationInfo) {
      score += 20;
    }

    // Units needed (15 points)
    maxScore += 15;
    if (context?.unitsNeeded || analysis.hasUnitsNeeded) {
      score += 15;
    }

    // Patient information (15 points)
    maxScore += 15;
    if (context?.patientAge || analysis.hasPatientInfo) {
      score += 15;
    }

    // Timeframe (10 points)
    maxScore += 10;
    if (analysis.hasTimeframe) {
      score += 10;
    }

    // Contact information (10 points)
    maxScore += 10;
    if (analysis.hasContactInfo) {
      score += 10;
    }

    // Urgency indicators (10 points)
    maxScore += 10;
    if (analysis.hasUrgencyIndicators) {
      score += 10;
    }

    return Math.round((score / maxScore) * 100);
  }

  /**
   * Generate enhanced text with improvements
   */
  private generateEnhancedText(
    originalText: string,
    analysis: RequestAnalysis,
    urgencyDetection: UrgencyDetection,
    context?: {
      bloodGroup?: BloodGroup;
      location?: string;
      patientAge?: number;
      unitsNeeded?: number;
    }
  ): string {
    let enhancedText = originalText.trim();

    // Add urgency prefix if detected but not clearly stated
    if (
      urgencyDetection.detectedLevel === 'emergency' &&
      !analysis.hasUrgencyIndicators
    ) {
      enhancedText = `URGENT: ${enhancedText}`;
    } else if (
      urgencyDetection.detectedLevel === 'high' &&
      !this.hasKeywords(originalText.toLowerCase(), this.HIGH_URGENCY_KEYWORDS)
    ) {
      enhancedText = `High Priority: ${enhancedText}`;
    }

    // Add missing critical information
    const additions: string[] = [];

    if (context?.bloodGroup && !analysis.hasBloodGroupMention) {
      additions.push(`Blood type needed: ${context.bloodGroup}`);
    }

    if (context?.unitsNeeded && !analysis.hasUnitsNeeded) {
      additions.push(`Units required: ${context.unitsNeeded}`);
    }

    if (context?.location && !analysis.hasLocationInfo) {
      additions.push(`Location: ${context.location}`);
    }

    if (context?.patientAge && !analysis.hasPatientInfo) {
      additions.push(`Patient age: ${context.patientAge} years`);
    }

    // Add timeframe if urgency is detected but no timeframe mentioned
    if (
      urgencyDetection.detectedLevel === 'emergency' &&
      !analysis.hasTimeframe
    ) {
      additions.push('Needed immediately');
    } else if (
      urgencyDetection.detectedLevel === 'high' &&
      !analysis.hasTimeframe
    ) {
      additions.push('Needed as soon as possible');
    }

    // Append additions
    if (additions.length > 0) {
      enhancedText += '\n\nAdditional details:\n' + additions.join('\n');
    }

    // Improve readability by adding structure
    if (analysis.wordCount > 50 && !enhancedText.includes('\n')) {
      enhancedText = this.addStructureToText(enhancedText);
    }

    return enhancedText;
  }

  /**
   * Generate improvement suggestions
   */
  private generateImprovementSuggestions(
    analysis: RequestAnalysis,
    urgencyDetection: UrgencyDetection,
    context?: {
      bloodGroup?: BloodGroup;
      location?: string;
      patientAge?: number;
      unitsNeeded?: number;
    }
  ): string[] {
    const suggestions: string[] = [];

    // Urgency-related suggestions
    if (
      urgencyDetection.detectedLevel === 'emergency' &&
      urgencyDetection.confidence < 0.8
    ) {
      suggestions.push(
        'Consider clearly stating this is an emergency if time-critical'
      );
    }

    if (
      urgencyDetection.detectedLevel === 'low' &&
      analysis.sentimentScore > 0.3
    ) {
      suggestions.push(
        'Your request seems urgent - consider specifying the timeframe needed'
      );
    }

    // Completeness suggestions
    if (!context?.bloodGroup && !analysis.hasBloodGroupMention) {
      suggestions.push('Specify the blood type needed for better matching');
    }

    if (!context?.location && !analysis.hasLocationInfo) {
      suggestions.push(
        'Include hospital or area location to help donors find you'
      );
    }

    if (!context?.unitsNeeded && !analysis.hasUnitsNeeded) {
      suggestions.push('Mention how many units of blood are needed');
    }

    if (!analysis.hasTimeframe) {
      suggestions.push(
        'Add when the blood is needed (today, tomorrow, this week)'
      );
    }

    if (!analysis.hasPatientInfo && !context?.patientAge) {
      suggestions.push('Consider adding patient age or condition for context');
    }

    if (!analysis.hasContactInfo) {
      suggestions.push('Include how donors can contact you or respond');
    }

    // Clarity suggestions
    if (analysis.wordCount < 10) {
      suggestions.push(
        'Provide more details to help donors understand your situation'
      );
    }

    if (analysis.wordCount > 150) {
      suggestions.push(
        'Consider making your request more concise while keeping key details'
      );
    }

    if (analysis.readabilityScore < 50) {
      suggestions.push(
        'Use simpler language and shorter sentences for clarity'
      );
    }

    // Tone suggestions
    if (analysis.sentimentScore < -0.2) {
      suggestions.push(
        'Consider using a more positive tone while maintaining urgency'
      );
    }

    return suggestions.slice(0, 5); // Limit to top 5 suggestions
  }

  /**
   * Helper methods
   */
  private hasUrgencyKeywords(text: string): boolean {
    return (
      this.EMERGENCY_KEYWORDS.some(keyword => text.includes(keyword)) ||
      this.HIGH_URGENCY_KEYWORDS.some(keyword => text.includes(keyword))
    );
  }

  private hasKeywords(text: string, keywords: string[]): boolean {
    return keywords.some(keyword => text.includes(keyword));
  }

  private hasBloodGroupMention(text: string): boolean {
    const bloodGroups = [
      'a+',
      'a-',
      'b+',
      'b-',
      'ab+',
      'ab-',
      'o+',
      'o-',
      'o positive',
      'o negative',
      'a positive',
      'a negative',
      'b positive',
      'b negative',
    ];
    return bloodGroups.some(group => text.includes(group));
  }

  private calculateSentimentScore(text: string): number {
    // Simple sentiment analysis based on keywords
    const urgentWords = [
      'urgent',
      'emergency',
      'critical',
      'desperate',
      'help',
      'please',
      'need',
    ];
    const positiveWords = [
      'thank',
      'grateful',
      'appreciate',
      'hope',
      'willing',
    ];
    const negativeWords = ['dying', 'critical', 'desperate', 'emergency'];

    let score = 0;
    urgentWords.forEach(word => {
      if (text.includes(word)) score += 0.2;
    });
    positiveWords.forEach(word => {
      if (text.includes(word)) score += 0.1;
    });
    negativeWords.forEach(word => {
      if (text.includes(word)) score += 0.3;
    });

    return Math.min(1, score);
  }

  private calculateReadabilityScore(text: string, wordCount: number): number {
    // Simple readability based on sentence length and word complexity
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const avgWordsPerSentence = wordCount / Math.max(sentences.length, 1);

    let score = 100;

    // Penalize very long sentences
    if (avgWordsPerSentence > 20) {
      score -= 30;
    } else if (avgWordsPerSentence > 15) {
      score -= 15;
    }

    // Penalize very short sentences (might be unclear)
    if (avgWordsPerSentence < 5) {
      score -= 20;
    }

    // Check for complex words (more than 2 syllables - simplified)
    const complexWords = text
      .split(/\s+/)
      .filter(
        word => word.length > 8 || (word.match(/[aeiou]/gi) || []).length > 3
      );

    const complexWordRatio = complexWords.length / wordCount;
    if (complexWordRatio > 0.3) {
      score -= 20;
    }

    return Math.max(0, Math.min(100, score));
  }

  private generateUrgencyReasoning(
    level: 'low' | 'medium' | 'high' | 'emergency',
    indicators: string[],
    analysis: RequestAnalysis
  ): string {
    if (level === 'emergency') {
      return `Detected as emergency due to keywords: ${indicators.join(', ')}. High sentiment urgency detected.`;
    } else if (level === 'high') {
      return `High urgency detected from keywords: ${indicators.join(', ')}${analysis.hasTimeframe ? ' and timeframe indicators' : ''}.`;
    } else if (level === 'medium') {
      return `Medium urgency inferred from keywords: ${indicators.join(', ')}${analysis.sentimentScore > 0.3 ? ' and urgent tone' : ''}.`;
    } else {
      return 'Low urgency - no specific urgency indicators found in the text.';
    }
  }

  private addStructureToText(text: string): string {
    // Simple text structuring - split long text into paragraphs
    const sentences = text.split(/(?<=[.!?])\s+/);
    if (sentences.length <= 2) return text;

    const structured: string[] = [];
    let currentParagraph: string[] = [];

    sentences.forEach(sentence => {
      currentParagraph.push(sentence);

      // Start new paragraph every 2-3 sentences or at logical breaks
      if (
        currentParagraph.length >= 3 ||
        (currentParagraph.length >= 2 && this.isLogicalBreak(sentence))
      ) {
        structured.push(currentParagraph.join(' '));
        currentParagraph = [];
      }
    });

    // Add remaining sentences
    if (currentParagraph.length > 0) {
      structured.push(currentParagraph.join(' '));
    }

    return structured.join('\n\n');
  }

  private isLogicalBreak(sentence: string): boolean {
    const breakIndicators = [
      'however',
      'additionally',
      'furthermore',
      'also',
      'please contact',
      'location:',
      'needed by',
    ];
    return breakIndicators.some(indicator =>
      sentence.toLowerCase().includes(indicator)
    );
  }

  /**
   * Batch enhance multiple requests for analytics
   */
  async batchEnhanceRequests(requests: string[]): Promise<EnhancedRequest[]> {
    const results: EnhancedRequest[] = [];

    for (const request of requests) {
      try {
        const enhanced = await this.enhanceRequest(request);
        results.push(enhanced);
      } catch (error) {
        console.error('Error enhancing request in batch:', error);
        // Continue with other requests
      }
    }

    return results;
  }

  /**
   * Get enhancement statistics for analytics
   */
  async getEnhancementStatistics(requests: string[]): Promise<{
    averageClarityScore: number;
    averageCompletenessScore: number;
    averageOverallScore: number;
    urgencyDistribution: Record<string, number>;
    commonImprovements: Record<string, number>;
    averageWordCount: number;
  }> {
    const enhancements = await this.batchEnhanceRequests(requests);

    if (enhancements.length === 0) {
      return {
        averageClarityScore: 0,
        averageCompletenessScore: 0,
        averageOverallScore: 0,
        urgencyDistribution: {},
        commonImprovements: {},
        averageWordCount: 0,
      };
    }

    const urgencyDistribution: Record<string, number> = {};
    const commonImprovements: Record<string, number> = {};
    let totalClarityScore = 0;
    let totalCompletenessScore = 0;
    let totalOverallScore = 0;
    let totalWordCount = 0;

    enhancements.forEach(enhancement => {
      totalClarityScore += enhancement.clarityScore;
      totalCompletenessScore += enhancement.completenessScore;
      totalOverallScore += enhancement.overallScore;
      totalWordCount += enhancement.originalText.split(/\s+/).length;

      // Count urgency levels
      urgencyDistribution[enhancement.urgencyLevel] =
        (urgencyDistribution[enhancement.urgencyLevel] || 0) + 1;

      // Count common improvements
      enhancement.suggestedImprovements.forEach(improvement => {
        commonImprovements[improvement] =
          (commonImprovements[improvement] || 0) + 1;
      });
    });

    return {
      averageClarityScore: Math.round(totalClarityScore / enhancements.length),
      averageCompletenessScore: Math.round(
        totalCompletenessScore / enhancements.length
      ),
      averageOverallScore: Math.round(totalOverallScore / enhancements.length),
      urgencyDistribution,
      commonImprovements,
      averageWordCount: Math.round(totalWordCount / enhancements.length),
    };
  }
}

export const aiRequestEnhancementService = new AIRequestEnhancementService();
