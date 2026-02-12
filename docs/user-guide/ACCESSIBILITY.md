# Accessibility Guide

## Our Commitment to Accessibility

The Blood Donation Platform is committed to ensuring digital accessibility for people with disabilities. We continually improve the user experience for everyone and apply relevant accessibility standards.

## Accessibility Features

### Screen Reader Support

The platform is fully compatible with popular screen readers:

- **NVDA** (Windows) - Free, open-source
- **JAWS** (Windows) - Industry standard
- **VoiceOver** (macOS, iOS) - Built-in Apple screen reader
- **TalkBack** (Android) - Built-in Android screen reader
- **Narrator** (Windows) - Built-in Windows screen reader

**Features:**
- Semantic HTML for proper structure
- ARIA labels on all interactive elements
- Descriptive alt text for images
- Form labels and error announcements
- Live regions for dynamic content updates
- Skip navigation links

### Keyboard Navigation

Navigate the entire platform without a mouse:

**Essential Keyboard Shortcuts:**

| Action | Shortcut |
|--------|----------|
| Navigate forward | Tab |
| Navigate backward | Shift + Tab |
| Activate button/link | Enter or Space |
| Close modal/dialog | Escape |
| Open main menu | Alt + M |
| Search | Alt + S |
| Create request | Alt + N |
| Open notifications | Alt + B |
| Open chat | Alt + C |
| Help menu | Alt + H |

**Navigation Tips:**
- Tab through all interactive elements in logical order
- Focus indicators show current position
- Skip links bypass repetitive navigation
- All functionality accessible via keyboard
- No keyboard traps

### Visual Accessibility

#### High Contrast Mode

Improve visibility with enhanced contrast:

**Activating High Contrast:**
1. Go to Settings > Accessibility
2. Enable "High Contrast Mode"
3. Choose contrast level:
   - **Standard**: WCAG AA compliant (4.5:1)
   - **Enhanced**: WCAG AAA compliant (7:1)
   - **Maximum**: Highest possible contrast

**Features:**
- Increased text contrast
- Bold borders and outlines
- Enhanced focus indicators
- Reduced transparency
- Clearer button states

#### Dark/Light Theme

Choose the theme that works best for you:

- **Dark Mode**: Reduces eye strain in low light
- **Light Mode**: Better for bright environments
- **Auto**: Switches based on time of day
- **System**: Matches device settings

**Toggle Theme:**
- Click sun/moon icon in header
- Or: Settings > Appearance > Theme
- Keyboard: Alt + T

#### Text Sizing

Adjust text size for comfortable reading:

**Text Size Options:**
- **Small**: 14px base
- **Medium**: 16px base (default)
- **Large**: 18px base
- **Extra Large**: 20px base
- **Huge**: 24px base

**Changing Text Size:**
1. Settings > Accessibility > Text Size
2. Use slider or preset buttons
3. Changes apply immediately
4. Affects all text platform-wide

**Browser Zoom:**
- Also supports browser zoom (Ctrl/Cmd + +/-)
- Layout remains responsive
- No horizontal scrolling

#### Color Blindness Support

Accommodations for color vision deficiencies:

**Color Blind Modes:**
- **Protanopia** (red-blind)
- **Deuteranopia** (green-blind)
- **Tritanopia** (blue-blind)
- **Monochromacy** (complete color blindness)

**Features:**
- Icons and patterns supplement color
- Text labels on color-coded items
- High contrast alternatives
- Status indicators use shapes and text

**Activating:**
Settings > Accessibility > Color Blind Mode

### Motor Accessibility

#### Large Touch Targets

All interactive elements meet or exceed WCAG guidelines:

- Minimum 44x44 pixels (mobile)
- Minimum 24x24 pixels (desktop)
- Adequate spacing between targets
- No precision required

#### Reduced Motion

Minimize animations for motion sensitivity:

**Activating Reduced Motion:**
1. Settings > Accessibility > Reduce Motion
2. Or use system preference (respects OS setting)

**Effects:**
- Disables auto-playing animations
- Removes parallax effects
- Reduces transition animations
- Eliminates unnecessary movement
- Maintains essential feedback

#### Voice Control

Control the platform using voice commands:

**Supported Voice Assistants:**
- **Dragon NaturallySpeaking** (Windows)
- **Voice Control** (macOS, iOS)
- **Voice Access** (Android)
- **Windows Speech Recognition**

**Voice Commands:**
- "Click [button name]"
- "Create new request"
- "Open notifications"
- "Send message"
- "Go to dashboard"

### Cognitive Accessibility

#### Simple Language

- Clear, concise instructions
- Plain language (no jargon)
- Consistent terminology
- Short sentences and paragraphs
- Bullet points for lists

#### Consistent Layout

- Predictable navigation structure
- Consistent button placement
- Familiar design patterns
- Clear visual hierarchy
- Logical content flow

#### Error Prevention

- Clear form labels
- Inline validation
- Helpful error messages
- Confirmation for critical actions
- Undo options where possible

#### Focus Management

- Logical tab order
- Visible focus indicators
- Focus trapped in modals
- Focus restored after actions
- Skip navigation links

### Hearing Accessibility

#### Visual Alerts

All audio alerts have visual equivalents:

- Notification badges
- Toast messages
- Screen flashes
- Icon indicators
- Status text

#### Captions and Transcripts

For any video or audio content:

- Closed captions available
- Transcripts provided
- Visual indicators for sounds
- No audio-only information

## Accessibility Settings

### Accessing Settings

**Desktop:**
1. Click profile icon
2. Select "Settings"
3. Choose "Accessibility" tab

**Mobile:**
1. Tap menu icon
2. Tap "Settings"
3. Tap "Accessibility"

**Keyboard:**
- Press Alt + H
- Select "Accessibility Settings"

### Available Settings

#### Visual Settings

- **Theme**: Dark, Light, Auto, System
- **High Contrast**: Off, Standard, Enhanced, Maximum
- **Text Size**: Small to Huge (5 levels)
- **Color Blind Mode**: Various types
- **Font**: Standard, Dyslexia-friendly, Monospace

#### Motion Settings

- **Reduce Motion**: On/Off
- **Auto-play Animations**: On/Off
- **Parallax Effects**: On/Off
- **Transition Speed**: Slow, Normal, Fast, Instant

#### Interaction Settings

- **Keyboard Shortcuts**: On/Off
- **Touch Target Size**: Standard, Large, Extra Large
- **Click Delay**: None, Short, Medium, Long
- **Sticky Keys**: On/Off

#### Audio Settings

- **Sound Effects**: On/Off
- **Notification Sounds**: On/Off
- **Volume**: 0-100%
- **Visual Alerts**: On/Off

#### Reading Settings

- **Reading Mode**: On/Off
- **Line Height**: Compact, Normal, Relaxed, Spacious
- **Letter Spacing**: Normal, Wide, Extra Wide
- **Word Spacing**: Normal, Wide, Extra Wide

### Saving Preferences

- Settings sync across devices
- Saved to your account
- Applied immediately
- Can reset to defaults anytime

## Using Assistive Technologies

### Screen Reader Instructions

#### Getting Started

1. **Enable Screen Reader**
   - Windows: NVDA or JAWS
   - Mac: VoiceOver (Cmd + F5)
   - iOS: VoiceOver (Settings > Accessibility)
   - Android: TalkBack (Settings > Accessibility)

2. **Navigate the Platform**
   - Use heading navigation (H key)
   - Jump between regions (D key)
   - List all links (Insert + F7)
   - List all form fields (F key)

3. **Common Announcements**
   - Page titles announced on load
   - Form errors read aloud
   - Button states (pressed, expanded)
   - Live region updates
   - Progress indicators

#### Screen Reader Tips

**Efficient Navigation:**
- Use heading levels to understand structure
- Jump to main content with skip link
- Use landmarks (navigation, main, aside)
- List all interactive elements
- Search for specific text

**Forms:**
- Labels read before fields
- Required fields announced
- Error messages read immediately
- Instructions provided upfront
- Confirmation messages announced

**Dynamic Content:**
- Live regions announce updates
- Loading states announced
- New messages announced
- Status changes announced
- Errors announced immediately

### Keyboard-Only Navigation

#### Navigation Patterns

**Main Navigation:**
1. Press Tab to enter navigation
2. Arrow keys to move between items
3. Enter to select
4. Escape to close menus

**Forms:**
1. Tab to move between fields
2. Arrow keys for radio buttons/dropdowns
3. Space to check/uncheck boxes
4. Enter to submit

**Modals/Dialogs:**
1. Focus moves to modal on open
2. Tab cycles within modal only
3. Escape closes modal
4. Focus returns to trigger element

**Lists:**
1. Tab to enter list
2. Arrow keys to navigate items
3. Enter to select/activate
4. Home/End for first/last item

#### Focus Indicators

- Visible outline on focused elements
- High contrast in all themes
- Animated for attention
- Never removed or hidden
- Customizable in settings

### Voice Control

#### Setting Up Voice Control

**Windows (Dragon):**
1. Install Dragon NaturallySpeaking
2. Complete voice training
3. Open platform in browser
4. Use voice commands

**macOS/iOS (Voice Control):**
1. System Preferences > Accessibility
2. Enable Voice Control
3. Complete setup
4. Use voice commands

**Android (Voice Access):**
1. Settings > Accessibility
2. Enable Voice Access
3. Complete tutorial
4. Use voice commands

#### Voice Commands

**Navigation:**
- "Show numbers" - Display clickable numbers
- "Click [number]" - Click numbered element
- "Scroll down/up" - Scroll page
- "Go back" - Navigate back
- "Show grid" - Display click grid

**Actions:**
- "Create request" - Start new blood request
- "Open messages" - View chat messages
- "Show notifications" - Open notification center
- "Search for [term]" - Search platform
- "Sign out" - Log out

**Dictation:**
- "Type [text]" - Enter text in field
- "Delete that" - Remove last entry
- "Clear field" - Empty current field
- "Submit form" - Submit current form

## WCAG Compliance

### Conformance Level

The Blood Donation Platform conforms to:

- **WCAG 2.1 Level AA** (target)
- **Section 508** (U.S. federal standard)
- **EN 301 549** (European standard)

### Compliance Details

#### Perceivable

✅ **Text Alternatives**: All images have alt text
✅ **Captions**: Video content has captions
✅ **Adaptable**: Content works in different presentations
✅ **Distinguishable**: Easy to see and hear content

#### Operable

✅ **Keyboard Accessible**: All functionality via keyboard
✅ **Enough Time**: Adjustable time limits
✅ **Seizures**: No flashing content
✅ **Navigable**: Multiple ways to find content

#### Understandable

✅ **Readable**: Clear, simple language
✅ **Predictable**: Consistent navigation and behavior
✅ **Input Assistance**: Error prevention and correction

#### Robust

✅ **Compatible**: Works with assistive technologies
✅ **Valid Code**: Semantic HTML
✅ **ARIA**: Proper ARIA attributes

### Known Limitations

We're actively working on:
- Enhanced voice command support
- Additional language translations
- Improved mobile screen reader experience
- More customization options

## Testing and Feedback

### Accessibility Testing

We regularly test with:
- Automated accessibility scanners
- Manual keyboard testing
- Screen reader testing (NVDA, JAWS, VoiceOver)
- User testing with people with disabilities
- Color contrast analyzers
- Mobile accessibility testing

### Report Accessibility Issues

Found an accessibility barrier? Please report it:

**Email**: accessibility@blooddonationplatform.org

**Include:**
- Description of the issue
- Page/feature affected
- Assistive technology used (if any)
- Browser and device information
- Screenshots or recordings (if possible)

**Response Time:**
- Acknowledgment within 24 hours
- Resolution timeline provided
- Updates on progress
- Notification when fixed

### Accessibility Feedback

We welcome feedback on:
- Missing accessibility features
- Improvement suggestions
- Usability challenges
- Success stories
- Feature requests

## Resources and Support

### Internal Resources

- **Video Tutorials**: Accessible tutorials with captions
- **Documentation**: Screen reader friendly docs
- **Help Center**: Searchable, accessible help articles
- **Live Chat**: Accessible chat support

### External Resources

**Screen Readers:**
- [NVDA](https://www.nvaccess.org/) - Free Windows screen reader
- [JAWS](https://www.freedomscientific.com/products/software/jaws/) - Professional screen reader
- [VoiceOver Guide](https://www.apple.com/accessibility/voiceover/) - Apple's guide

**Accessibility Organizations:**
- [W3C WAI](https://www.w3.org/WAI/) - Web accessibility initiative
- [WebAIM](https://webaim.org/) - Accessibility resources
- [A11Y Project](https://www.a11yproject.com/) - Community-driven accessibility

**Assistive Technology:**
- [Dragon](https://www.nuance.com/dragon.html) - Voice control software
- [ZoomText](https://www.zoomtext.com/) - Screen magnification
- [Read&Write](https://www.texthelp.com/products/read-write/) - Literacy support

### Contact Accessibility Team

**Email**: accessibility@blooddonationplatform.org
**Phone**: 1-800-DONATE-BLOOD (mention accessibility)
**Live Chat**: Available 24/7 with accessibility support

---

**We're committed to making blood donation accessible to everyone.** Your feedback helps us improve!

*Last Updated: 2024*
*Next Review: Quarterly*
