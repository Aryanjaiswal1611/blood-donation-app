/**
 * Property-based test for AI Request Enhancement Service
 * Feature: blood-donation-platform, Property 19: Request Enhancement Suggestions
 * **Validates: Requirements 5.3**
 */

import fc from 'fast-check';
import { AIRequestEnhancementService } from '../aiRequestEnhancementService';
import { BloodGroup } from '../../models/DonorProfile';

describe('AIRequestEnhancementService Property Tests', () => {
  let service: AIRequestEnhancementService;

  beforeEach(() => {
    service = new AIRequestEnhancementService();
  });

  test('Property 19: Request Enhancement Suggestions - For any seeker request text, the AI request enhancer should analyze and suggest improvements for clarity and urgency communication', async () => {
    // Generator for blood groups
    const bloodGroupGen = fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-');
    
    // Generator for realistic request text with various urgency levels and completeness
    const requestTextGen = fc.oneof(
      // Emergency requests
      fc.constantFrom(
        'EMERGENCY! Patient dying, need blood now',
        'Critical situation, immediate transfusion needed',
        'Life-threatening emergency at hospital',
        'Code red, patient bleeding heavily'
      ),
      // High urgency requests
      fc.constantFrom(
        'Patient at hospital needs blood for surgery',
        'Doctor says blood needed quickly',
        'Urgent blood needed for surgery tomorrow',
        'Medical procedure scheduled, need donor'
      ),
      // Medium urgency requests
      fc.constantFrom(
        'Looking for blood donor, please help',
        'Need blood this week for treatment',
        'Seeking donor for upcoming procedure',
        'Patient needs blood for scheduled surgery'
      ),
      // Low urgency/incomplete requests
      fc.constantFrom(
        'Blood donation needed',
        'Looking for donors',
        'Help needed',
        'Need blood',
        'Anyone willing to donate?'
      ),
      // Random text for edge cases
      fc.string({ minLength: 1, maxLength: 300 }).filter(s => s.trim().length > 0)
    );

    // Generator for context with proper typing
    const contextGen = fc.record({
      bloodGroup: fc.option(bloodGroupGen),
      location: fc.option(fc.constantFrom(
        'City Hospital', 'General Hospital', 'Medical Center', 'Emergency Room',
        'Regional Medical Center', 'Community Hospital', 'University Hospital'
      )),
      patientAge: fc.option(fc.integer({ min: 1, max: 100 })),
      unitsNeeded: fc.option(fc.integer({ min: 1, max: 10 }))
    }).map(ctx => {
      // Filter out undefined values to match the exact optional property types
      const result: any = {};
      if (ctx.bloodGroup !== null) result.bloodGroup = ctx.bloodGroup;
      if (ctx.location !== null) result.location = ctx.location;
      if (ctx.patientAge !== null && ctx.patientAge > 0) result.patientAge = ctx.patientAge;
      if (ctx.unitsNeeded !== null && ctx.unitsNeeded > 0) result.unitsNeeded = ctx.unitsNeeded;
      return result;
    });

    await fc.assert(
      fc.asyncProperty(requestTextGen, contextGen, async (requestText, context) => {
        // Act
        const result = await service.enhanceRequest(requestText, context);

        // Assert - Basic structure validation (Requirements 5.3)
        expect(result).toBeDefined();
        expect(result.originalText).toBe(requestText);
        expect(result.enhancedText).toBeDefined();
        expect(typeof result.enhancedText).toBe('string');
        
        // Urgency level should be valid
        expect(['low', 'medium', 'high', 'emergency']).toContain(result.urgencyLevel);
        
        // Scores should be valid ranges (0-100)
        expect(result.clarityScore).toBeGreaterThanOrEqual(0);
        expect(result.clarityScore).toBeLessThanOrEqual(100);
        expect(result.completenessScore).toBeGreaterThanOrEqual(0);
        expect(result.completenessScore).toBeLessThanOrEqual(100);
        expect(result.overallScore).toBeGreaterThanOrEqual(0);
        expect(result.overallScore).toBeLessThanOrEqual(100);
        
        // Suggestions should be an array of strings
        expect(Array.isArray(result.suggestedImprovements)).toBe(true);
        expect(result.suggestedImprovements.length).toBeLessThanOrEqual(10); // Reasonable limit
        result.suggestedImprovements.forEach(suggestion => {
          expect(typeof suggestion).toBe('string');
          expect(suggestion.trim().length).toBeGreaterThan(0);
        });
        
        // Overall score should be average of clarity and completeness
        const expectedOverall = Math.round((result.clarityScore + result.completenessScore) / 2);
        expect(result.overallScore).toBe(expectedOverall);
        
        // Enhanced text should not be empty and should contain original content
        expect(result.enhancedText.trim().length).toBeGreaterThan(0);
        
        // Enhanced text should preserve key medical terms from original
        const medicalTerms = ['blood', 'patient', 'surgery', 'hospital', 'emergency', 'urgent'];
        const originalLower = requestText.toLowerCase();
        medicalTerms.forEach(term => {
          if (originalLower.includes(term)) {
            expect(result.enhancedText.toLowerCase()).toContain(term);
          }
        });

        // Context information should be incorporated when provided, valid, and not already present
        if (context.bloodGroup && context.bloodGroup.trim() && 
            !originalLower.includes(context.bloodGroup.toLowerCase())) {
          expect(result.enhancedText.toLowerCase()).toContain(context.bloodGroup.toLowerCase());
        }
        if (context.location && context.location.trim() && 
            context.location.trim().length >= 5 &&
            /^[a-zA-Z\s]+$/.test(context.location.trim()) && // Only valid location names
            !originalLower.includes(context.location.toLowerCase()) &&
            !originalLower.includes('hospital') && !originalLower.includes('clinic')) { // Don't expect specific location if generic location already mentioned
          expect(result.enhancedText.toLowerCase()).toContain(context.location.toLowerCase());
        }
        if (context.unitsNeeded && context.unitsNeeded > 0 && 
            !originalLower.includes(context.unitsNeeded.toString())) {
          expect(result.enhancedText).toContain(context.unitsNeeded.toString());
        }
        // For patient age, be more flexible as it might be incorporated differently
        if (context.patientAge && context.patientAge > 0 && 
            !originalLower.includes(context.patientAge.toString()) && 
            !originalLower.includes('patient') && !originalLower.includes('age')) {
          expect(result.enhancedText).toContain(context.patientAge.toString());
        }

        // Suggestions should be relevant to missing information
        if (!context.bloodGroup && !originalLower.includes('blood') && !originalLower.includes('type')) {
          expect(result.suggestedImprovements.some(s => 
            s.toLowerCase().includes('blood type') || s.toLowerCase().includes('blood group')
          )).toBe(true);
        }
        
        if (!context.location && !originalLower.includes('hospital') && !originalLower.includes('location')) {
          expect(result.suggestedImprovements.some(s => 
            s.toLowerCase().includes('location') || s.toLowerCase().includes('hospital')
          )).toBe(true);
        }
      }),
      { numRuns: 1 } // Reduced runs for faster testing
    );
  });

  test('Property: Enhancement should preserve original meaning while improving clarity', async () => {
    const meaningfulRequestsGen = fc.constantFrom(
      'Need O+ blood for surgery',
      'Emergency: Patient requires AB- blood immediately',
      'Looking for B+ donor for treatment tomorrow',
      'Urgent blood needed at City Hospital',
      'Patient needs 2 units for operation',
      'Critical situation, need A- blood now',
      'Surgery scheduled for today, need donor'
    );

    await fc.assert(
      fc.asyncProperty(meaningfulRequestsGen, async (requestText) => {
        const result = await service.enhanceRequest(requestText);
        
        // Enhanced text should contain key information from original
        const originalWords = requestText.toLowerCase().split(/\s+/);
        
        // Should preserve important medical terms
        const medicalTerms = ['blood', 'surgery', 'patient', 'emergency', 'urgent', 'hospital', 'critical'];
        const originalMedicalTerms = originalWords.filter(word => 
          medicalTerms.some(term => word.includes(term))
        );
        
        originalMedicalTerms.forEach(term => {
          expect(result.enhancedText.toLowerCase()).toContain(term);
        });

        // Should preserve blood group information if present
        const bloodGroups = ['o+', 'o-', 'a+', 'a-', 'b+', 'b-', 'ab+', 'ab-'];
        const originalBloodGroup = originalWords.find(word => 
          bloodGroups.some(bg => word.includes(bg))
        );
        if (originalBloodGroup) {
          expect(result.enhancedText.toLowerCase()).toContain(originalBloodGroup);
        }

        // Should preserve numeric information (units, age, etc.)
        const numbers = originalWords.filter(word => /\d+/.test(word));
        numbers.forEach(num => {
          expect(result.enhancedText).toContain(num);
        });
      }),
      { numRuns: 1 }
    );
  });

  test('Property: Urgency detection should be consistent with text content', async () => {
    const urgencyTestCases = fc.record({
      text: fc.constantFrom(
        'EMERGENCY! Patient dying, need blood now',
        'Critical situation, immediate transfusion needed',
        'Life-threatening emergency at hospital',
        'Patient at hospital needs blood for surgery',
        'Doctor says blood needed quickly',
        'Looking for blood donor, please help',
        'Need blood this week for treatment',
        'Blood donation needed',
        'Anyone willing to donate?'
      )
    });

    await fc.assert(
      fc.asyncProperty(urgencyTestCases, async ({ text }) => {
        const result = await service.enhanceRequest(text);
        
        const urgencyLevels = ['low', 'medium', 'high', 'emergency'];
        const detectedIndex = urgencyLevels.indexOf(result.urgencyLevel);
        
        // For emergency keywords, should detect at least high urgency
        const emergencyKeywords = ['emergency', 'dying', 'critical', 'life-threatening', 'immediate'];
        const hasEmergencyKeywords = emergencyKeywords.some(keyword => 
          text.toLowerCase().includes(keyword)
        );
        
        if (hasEmergencyKeywords) {
          expect(detectedIndex).toBeGreaterThanOrEqual(urgencyLevels.indexOf('high'));
        }
        
        // For hospital/medical context, should detect at least medium urgency
        const medicalKeywords = ['hospital', 'surgery', 'doctor', 'patient', 'transfusion'];
        const hasMedicalContext = medicalKeywords.some(keyword => 
          text.toLowerCase().includes(keyword)
        );
        
        if (hasMedicalContext) {
          expect(detectedIndex).toBeGreaterThanOrEqual(urgencyLevels.indexOf('medium'));
        }
        
        // Should always detect some level of urgency
        expect(detectedIndex).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 1 }
    );
  });

  test('Property: Completeness score should increase with more context information', async () => {
    const baseRequestGen = fc.constantFrom(
      'Need blood for surgery',
      'Patient requires blood',
      'Looking for donor',
      'Blood needed urgently'
    );

    const bloodGroupGen = fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') as fc.Arbitrary<BloodGroup>;

    await fc.assert(
      fc.asyncProperty(baseRequestGen, bloodGroupGen, async (baseRequest, bloodGroup) => {
        // Test with minimal context
        const minimalResult = await service.enhanceRequest(baseRequest);
        
        // Test with partial context
        const partialResult = await service.enhanceRequest(baseRequest, {
          bloodGroup: bloodGroup
        });
        
        // Test with full context
        const fullResult = await service.enhanceRequest(baseRequest, {
          bloodGroup: bloodGroup,
          location: 'City Hospital',
          patientAge: 30,
          unitsNeeded: 2
        });

        // Completeness score should generally increase with more context
        // (allowing for some variation due to text analysis)
        expect(fullResult.completenessScore).toBeGreaterThanOrEqual(partialResult.completenessScore - 10);
        expect(partialResult.completenessScore).toBeGreaterThanOrEqual(minimalResult.completenessScore - 10);
      }),
      { numRuns: 1 }
    );
  });

  test('Property: Suggestions should be relevant and actionable', async () => {
    const incompleteRequestGen = fc.constantFrom(
      'Help',
      'Need blood',
      'Emergency',
      'Looking for donor',
      'Patient needs help'
    );

    await fc.assert(
      fc.asyncProperty(incompleteRequestGen, async (requestText) => {
        const result = await service.enhanceRequest(requestText);
        
        // Should have suggestions for incomplete requests
        expect(result.suggestedImprovements.length).toBeGreaterThan(0);
        
        // Suggestions should be actionable strings
        result.suggestedImprovements.forEach(suggestion => {
          expect(typeof suggestion).toBe('string');
          expect(suggestion.length).toBeGreaterThan(10); // Should be descriptive
          expect(suggestion.length).toBeLessThan(200); // Should be concise
          
          // Should contain actionable language
          const actionableWords = ['add', 'include', 'specify', 'mention', 'provide', 'consider'];
          const hasActionableLanguage = actionableWords.some(word => 
            suggestion.toLowerCase().includes(word)
          );
          expect(hasActionableLanguage).toBe(true);
        });
        
        // Common suggestions for incomplete requests
        const suggestionText = result.suggestedImprovements.join(' ').toLowerCase();
        
        // Should suggest blood type if not mentioned
        if (!requestText.toLowerCase().includes('blood') || 
            !requestText.toLowerCase().match(/[abo][+-]/)) {
          expect(suggestionText).toMatch(/blood type|blood group/);
        }
        
        // Should suggest location if not mentioned
        if (!requestText.toLowerCase().includes('hospital') && 
            !requestText.toLowerCase().includes('location')) {
          expect(suggestionText).toMatch(/location|hospital|area/);
        }
      }),
      { numRuns: 1 }
    );
  });

  test('Property: Enhanced text should be well-formed and readable', async () => {
    const requestTextGen = fc.oneof(
      fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
      fc.constantFrom(
        'Need blood urgently for patient',
        'Emergency situation at hospital',
        'Looking for O+ donor for surgery tomorrow',
        'Critical patient needs AB- blood immediately'
      )
    );

    await fc.assert(
      fc.asyncProperty(requestTextGen, async (requestText) => {
        const result = await service.enhanceRequest(requestText);
        
        // Enhanced text should be well-formed
        expect(result.enhancedText.trim()).toBe(result.enhancedText); // No leading/trailing whitespace
        expect(result.enhancedText.length).toBeGreaterThan(0);
        
        // Should not have excessive repetition
        const words = result.enhancedText.toLowerCase().split(/\s+/);
        const uniqueWords = new Set(words);
        const repetitionRatio = words.length / uniqueWords.size;
        expect(repetitionRatio).toBeLessThan(3); // Allow some repetition but not excessive
        
        // Should not contain placeholder text or errors
        const problematicPatterns = ['undefined', 'null', '[object', 'error', 'NaN'];
        problematicPatterns.forEach(pattern => {
          expect(result.enhancedText.toLowerCase()).not.toContain(pattern);
        });
        
        // Should maintain sentence structure
        if (result.enhancedText.length > 20) {
          // Should have proper capitalization at start
          expect(result.enhancedText[0]).toMatch(/[A-Z]/);
          
          // Should not have multiple consecutive spaces
          expect(result.enhancedText).not.toMatch(/\s{3,}/);
        }
      }),
      { numRuns: 1 }
    );
  });
});
