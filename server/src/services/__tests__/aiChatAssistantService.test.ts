/**
 * Unit tests for AI Chat Assistant Service
 */

import { aiChatAssistantService } from '../aiChatAssistantService';

describe('AIChatAssistantService', () => {
  describe('getAssistantResponse', () => {
    it('should return FAQ answer for eligibility age question', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'What is the minimum age to donate blood?',
        language: 'en'
      });

      expect(response.answer).toContain('17 years old');
      expect(response.category).toBe('eligibility');
      expect(response.confidence).toBeGreaterThan(0.7);
      expect(response.language).toBe('en');
    });

    it('should return FAQ answer for weight requirement question', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'What is the minimum weight requirement?',
        language: 'en'
      });

      expect(response.answer).toContain('110 pounds');
      expect(response.category).toBe('eligibility');
      expect(response.confidence).toBeGreaterThan(0.5);
    });

    it('should return FAQ answer for donation frequency question', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'How often can I donate blood?',
        language: 'en'
      });

      expect(response.answer).toContain('56 days');
      expect(response.category).toBe('eligibility');
      expect(response.confidence).toBeGreaterThan(0.7);
    });

    it('should categorize safety questions correctly', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'Is blood donation safe?',
        language: 'en'
      });

      expect(response.category).toBe('safety');
      expect(response.answer).toContain('safe');
    });

    it('should categorize process questions correctly', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'How long does blood donation take?',
        language: 'en'
      });

      expect(response.category).toBe('process');
      expect(response.answer).toContain('45-60 minutes');
    });

    it('should categorize emergency questions correctly', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'How do I respond to an emergency blood request?',
        language: 'en'
      });

      expect(response.category).toBe('emergency');
      expect(response.answer).toContain('emergency');
    });
  });

  describe('Multilingual Support', () => {
    it('should return Spanish answer for Spanish query', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: '¿Cuál es la edad mínima para donar sangre?',
        language: 'es'
      });

      expect(response.answer).toContain('17 años');
      expect(response.language).toBe('es');
      expect(response.confidence).toBeGreaterThan(0.5);
    });

    it('should return French answer for French query', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'Quel est l\'âge minimum pour donner du sang?',
        language: 'fr'
      });

      expect(response.answer).toContain('17 ans');
      expect(response.language).toBe('fr');
    });

    it('should return Hindi answer for Hindi query', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'रक्तदान के लिए न्यूनतम आयु क्या है?',
        language: 'hi'
      });

      expect(response.answer).toContain('17 वर्ष');
      expect(response.language).toBe('hi');
    });

    it('should default to English for unsupported language', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'What is the minimum age?',
        language: 'de' // German not supported
      });

      expect(response.language).toBe('en');
      expect(response.answer).toContain('17 years old');
    });

    it('should handle missing language parameter', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'What is the minimum age?'
      });

      expect(response.language).toBe('en');
    });
  });

  describe('Context-Aware Responses', () => {
    it('should provide eligibility info for donor with recent donation', async () => {
      const lastDonation = new Date();
      lastDonation.setDate(lastDonation.getDate() - 30); // 30 days ago

      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'When can I donate again?',
        language: 'en',
        userContext: {
          isDonor: true,
          lastDonationDate: lastDonation
        }
      });

      expect(response.answer).toContain('26 days');
      expect(response.confidence).toBeGreaterThan(0.8);
    });

    it('should indicate donor is eligible if 56+ days passed', async () => {
      const lastDonation = new Date();
      lastDonation.setDate(lastDonation.getDate() - 60); // 60 days ago

      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'When can I donate again?',
        language: 'en',
        userContext: {
          isDonor: true,
          lastDonationDate: lastDonation
        }
      });

      expect(response.answer).toContain('eligible');
      expect(response.confidence).toBeGreaterThan(0.8);
    });

    it('should provide blood group compatibility info', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'Who can I donate to?',
        language: 'en',
        userContext: {
          isDonor: true,
          bloodGroup: 'O-'
        }
      });

      expect(response.answer).toContain('O-');
      expect(response.answer).toContain('universal donor');
      expect(response.confidence).toBeGreaterThan(0.8);
    });

    it('should provide location-based response', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'Where can I donate?',
        language: 'en',
        userContext: {
          isDonor: true,
          location: 'New York'
        }
      });

      expect(response.answer).toContain('New York');
      expect(response.confidence).toBeGreaterThan(0.7);
    });

    it('should provide new user tips when isNewUser is true', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'How do I prepare for donation?',
        language: 'en',
        userContext: {
          isNewUser: true,
          isDonor: true
        }
      });

      expect(response.contextualTips).toBeDefined();
      expect(response.contextualTips!.length).toBeGreaterThan(0);
    });

    it('should not provide new user tips for experienced users', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'How do I prepare for donation?',
        language: 'en',
        userContext: {
          isNewUser: false,
          isDonor: true
        }
      });

      expect(response.contextualTips).toBeUndefined();
    });
  });

  describe('Related Questions', () => {
    it('should return related questions for eligibility category', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'What is the minimum age?',
        language: 'en'
      });

      expect(response.relatedQuestions).toBeDefined();
      expect(response.relatedQuestions.length).toBeGreaterThan(0);
      expect(response.relatedQuestions.length).toBeLessThanOrEqual(3);
    });

    it('should not include current question in related questions', async () => {
      const question = 'What is the minimum age to donate blood?';
      const response = await aiChatAssistantService.getAssistantResponse({
        question,
        language: 'en'
      });

      expect(response.relatedQuestions).not.toContain(question);
    });

    it('should return related questions in requested language', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: '¿Cuál es la edad mínima?',
        language: 'es'
      });

      expect(response.relatedQuestions.length).toBeGreaterThan(0);
      // At least one related question should be in Spanish
      const hasSpanishQuestion = response.relatedQuestions.some(q => 
        q.includes('¿') || q.includes('é') || q.includes('á')
      );
      expect(hasSpanishQuestion).toBe(true);
    });
  });

  describe('FAQ Utility Methods', () => {
    it('should get FAQ by ID', () => {
      const faq = aiChatAssistantService.getFAQById('eligibility-age', 'en');
      
      expect(faq).toBeDefined();
      expect(faq?.id).toBe('eligibility-age');
      expect(faq?.question).toContain('minimum age');
    });

    it('should return null for non-existent FAQ ID', () => {
      const faq = aiChatAssistantService.getFAQById('non-existent-id', 'en');
      expect(faq).toBeNull();
    });

    it('should get FAQs by category', () => {
      const faqs = aiChatAssistantService.getFAQsByCategory('eligibility', 'en');
      
      expect(faqs.length).toBeGreaterThan(0);
      expect(faqs.every(faq => faq.category === 'eligibility')).toBe(true);
    });

    it('should sort FAQs by priority', () => {
      const faqs = aiChatAssistantService.getFAQsByCategory('eligibility', 'en');
      
      for (let i = 0; i < faqs.length - 1; i++) {
        expect(faqs[i].priority).toBeGreaterThanOrEqual(faqs[i + 1].priority);
      }
    });

    it('should get all supported languages', () => {
      const languages = aiChatAssistantService.getSupportedLanguages();
      
      expect(languages).toContain('en');
      expect(languages).toContain('es');
      expect(languages).toContain('fr');
      expect(languages).toContain('hi');
      expect(languages.length).toBeGreaterThan(0);
    });

    it('should search FAQs by keyword', () => {
      const results = aiChatAssistantService.searchFAQs('age', 'en');
      
      expect(results.length).toBeGreaterThan(0);
      expect(results.some(faq => 
        faq.question.toLowerCase().includes('age') || 
        faq.keywords.includes('age')
      )).toBe(true);
    });

    it('should search FAQs case-insensitively', () => {
      const results = aiChatAssistantService.searchFAQs('AGE', 'en');
      expect(results.length).toBeGreaterThan(0);
    });

    it('should return empty array for non-matching keyword', () => {
      const results = aiChatAssistantService.searchFAQs('xyzabc123', 'en');
      expect(results.length).toBe(0);
    });
  });

  describe('Blood Group Compatibility', () => {
    it('should provide correct compatibility for O- universal donor', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'Who can I donate to?',
        language: 'en',
        userContext: {
          bloodGroup: 'O-'
        }
      });

      expect(response.answer).toContain('universal donor');
    });

    it('should provide correct compatibility for AB+ universal recipient', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'Who can I donate to?',
        language: 'en',
        userContext: {
          bloodGroup: 'AB+'
        }
      });

      expect(response.answer).toContain('AB+');
    });

    it('should provide correct compatibility for A+ blood type', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'Who can I donate to?',
        language: 'en',
        userContext: {
          bloodGroup: 'A+'
        }
      });

      expect(response.answer).toContain('A+');
      expect(response.answer).toContain('AB+');
    });
  });

  describe('Error Handling', () => {
    it('should handle empty question gracefully', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: '',
        language: 'en'
      });

      expect(response).toBeDefined();
      expect(response.answer).toBeDefined();
      expect(response.category).toBeDefined();
    });

    it('should handle very long questions', async () => {
      const longQuestion = 'What is the minimum age '.repeat(50);
      const response = await aiChatAssistantService.getAssistantResponse({
        question: longQuestion,
        language: 'en'
      });

      expect(response).toBeDefined();
      expect(response.answer).toBeDefined();
    });

    it('should handle special characters in questions', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'What is the minimum age??? !!!',
        language: 'en'
      });

      expect(response).toBeDefined();
      expect(response.answer).toContain('17 years old');
    });
  });

  describe('Confidence Scoring', () => {
    it('should have high confidence for exact FAQ matches', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'What is the minimum age to donate blood?',
        language: 'en'
      });

      expect(response.confidence).toBeGreaterThan(0.9);
    });

    it('should have lower confidence for vague questions', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'Tell me about blood',
        language: 'en'
      });

      expect(response.confidence).toBeLessThan(0.9);
    });

    it('should have confidence between 0 and 1', async () => {
      const response = await aiChatAssistantService.getAssistantResponse({
        question: 'How often can I donate?',
        language: 'en'
      });

      expect(response.confidence).toBeGreaterThanOrEqual(0);
      expect(response.confidence).toBeLessThanOrEqual(1);
    });
  });
});
