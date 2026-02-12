/**
 * Unit tests for AI Request Enhancement Service
 * Tests specific examples and edge cases for blood request enhancement
 */

import { AIRequestEnhancementService } from '../aiRequestEnhancementService';
import { BloodGroup } from '../../models/DonorProfile';

describe('AIRequestEnhancementService', () => {
  let service: AIRequestEnhancementService;

  beforeEach(() => {
    service = new AIRequestEnhancementService();
  });

  describe('enhanceRequest', () => {
    test('should enhance a basic request with missing information', async () => {
      const originalText = 'Need blood urgently';
      const context = {
        bloodGroup: 'O+' as BloodGroup,
        location: 'City Hospital',
        unitsNeeded: 2
      };

      const result = await service.enhanceRequest(originalText, context);

      expect(result.originalText).toBe(originalText);
      expect(result.enhancedText).toContain('URGENT');
      expect(result.urgencyLevel).toBe('high');
      expect(result.suggestedImprovements).toHaveLength(expect.any(Number));
      expect(result.clarityScore).toBeGreaterThan(0);
      expect(result.completenessScore).toBeGreaterThan(0);
      expect(result.overallScore).toBeGreaterThan(0);
    });

    test('should detect emergency urgency level correctly', async () => {
      const originalText = 'EMERGENCY! Patient is dying and needs immediate blood transfusion. Critical situation at City Hospital.';
      
      const result = await service.enhanceRequest(originalText);

      expect(result.urgencyLevel).toBe('emergency');
      expect(result.suggestedImprovements).toContain(expect.stringMatching(/blood type|units/i));
    });

    test('should provide high completeness score for detailed request', async () => {
      const originalText = 'Urgent blood needed for 25-year-old male patient at City Hospital. Need 2 units of O+ blood for surgery tomorrow. Please contact if available.';
      const context = {
        bloodGroup: 'O+' as BloodGroup,
        location: 'City Hospital',
        patientAge: 25,
        unitsNeeded: 2
      };

      const result = await service.enhanceRequest(originalText, context);

      expect(result.completenessScore).toBeGreaterThan(80);
      expect(result.clarityScore).toBeGreaterThan(70);
      expect(result.suggestedImprovements.length).toBeLessThan(3);
    });

    test('should handle empty or very short requests', async () => {
      const originalText = 'Help';
      
      const result = await service.enhanceRequest(originalText);

      expect(result.urgencyLevel).toBe('low');
      expect(result.clarityScore).toBeLessThan(50);
      expect(result.completenessScore).toBeLessThan(30);
      expect(result.suggestedImprovements).toContain(expect.stringMatching(/more details|blood type|location/i));
    });
  });

  describe('urgency detection', () => {
    test('should detect emergency level for critical keywords', async () => {
      const emergencyTexts = [
        'Patient is dying, need blood now',
        'Critical emergency at hospital',
        'Life-threatening situation, immediate transfusion needed'
      ];

      for (const text of emergencyTexts) {
        const result = await service.enhanceRequest(text);
        expect(result.urgencyLevel).toBe('emergency');
      }
    });
  });
});