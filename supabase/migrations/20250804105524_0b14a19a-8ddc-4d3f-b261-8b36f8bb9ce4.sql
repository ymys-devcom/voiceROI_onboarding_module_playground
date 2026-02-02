-- Insert question blocks for the AI agent configuration quiz
INSERT INTO public.question_blocks (title, description, order_index) VALUES
('Company Information', 'Basic information about your company and primary contacts', 1),
('Business Overview', 'Detailed overview of your business operations and services', 2),
('Customers & Interactions', 'How you want the AI to interact with your customers', 3),
('Leads & Qualification', 'Lead generation and qualification processes', 4),
('AI Agent Configuration', 'Core AI agent setup and workflow integration', 5),
('Call Routing and Escalation', 'How calls should be transferred and escalated', 6),
('AI Agent Customization & Persona', 'Personality and voice preferences for your AI agent', 7),
('Expectations & Performance Metrics', 'Success metrics and performance expectations', 8),
('CRM & Tech Integration', 'Technical integrations and system requirements', 9),
('Calendar & Scheduling', 'Appointment booking and scheduling preferences', 10),
('Scripts & Call Resources', 'Training materials and reference resources', 11),
('Feedback & Closing', 'Communication preferences and additional notes', 12);

-- Insert questions for Company Information block
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'Company Information'), 'Full Name', 'text', 1, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Company Information'), 'Company Name', 'text', 2, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Company Information'), 'Email', 'email', 3, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Company Information'), 'Phone Number', 'tel', 4, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Company Information'), 'Main Contact Person Name', 'text', 5, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Company Information'), 'Main Contact Person Email', 'email', 6, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Company Information'), 'Main Contact Person Phone', 'tel', 7, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Company Information'), 'Preferred Communication Method', 'select', 8, true, '["Email", "Phone", "Text/SMS", "In-person"]');

-- Insert questions for Business Overview block
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'How should the AI Agent refer to your company?', 'text', 1, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'Hours of Operation', 'textarea', 2, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'Emergency service availability', 'radio', 3, true, '["24/7 Emergency Service", "Business Hours Only", "Limited Emergency Hours", "No Emergency Service"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'Key Products/Services to Highlight', 'textarea', 4, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'Industry & Type of Utility Service', 'select', 5, true, '["Electricity", "Gas", "Water", "HVAC", "Internet", "Telecommunications", "Other"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'Company Mission & Values AI Agent Should Embody', 'textarea', 6, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'Overview of Current Business Operations', 'textarea', 7, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'Definition of an Ideal Client for your Business', 'textarea', 8, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'Areas Served (Cities, Zip Codes, or Regions Covered)', 'textarea', 9, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Business Overview'), 'Any Seasonal Promotions, Discounts, or Service Packages AI Should Mention?', 'textarea', 10, false, null);

-- Insert questions for Customers & Interactions block
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'Target Audience', 'checkbox', 1, true, '["B2B", "B2C", "Residential", "Commercial", "Industrial"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'Current Process for Handling Customer Interactions', 'textarea', 2, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'Common Customer Questions & Issues', 'textarea', 3, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'How should the AI greet and assist callers?', 'textarea', 4, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'Should AI handle both new and existing customers?', 'radio', 5, true, '["Yes, handle both", "New customers only", "Existing customers only"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'If handling existing customers, how should it verify accounts?', 'textarea', 6, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'What customer inquiries should AI be trained to handle?', 'textarea', 7, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'How should AI handle service outages, delays, or unexpected disruptions?', 'textarea', 8, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'What details should AI collect before scheduling an appointment?', 'textarea', 9, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'How should AI handle frustrated or upset customers?', 'textarea', 10, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'Should AI offer self-service options?', 'radio', 11, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Customers & Interactions'), 'If yes, what self-service options?', 'textarea', 12, false, null);

-- Insert questions for Leads & Qualification block
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'How Leads Are Generated & Qualified', 'textarea', 1, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'AI Actions per Lead Type (Transfer, Book, Take Message)', 'textarea', 2, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'Call Transfer Number(s) for Different Situations', 'textarea', 3, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'Should AI Confirm if caller''s location is within Service Area?', 'radio', 4, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'Should AI Mention Pricing?', 'radio', 5, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'If yes, provide pricing details', 'textarea', 6, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'How should AI handle requests for discount or price negotiation?', 'textarea', 7, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'Specific qualifying questions the AI should ask?', 'textarea', 8, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'Most important qualifying questions?', 'textarea', 9, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'Should AI prioritize high-intent leads for human follow-up?', 'radio', 10, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'How should AI handle repeat callers/customers?', 'textarea', 11, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Leads & Qualification'), 'How should AI respond to vague inquiries like "I''m just looking around"?', 'textarea', 12, true, null);

-- Insert questions for AI Agent Configuration block
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'Main Goals for AI Implementation', 'checkbox', 1, true, '["Customer Support", "Sales", "Lead Generation", "Appointment Scheduling", "Information Delivery"]'),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'Current Challenges AI Should Address', 'textarea', 2, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'Specific Tasks AI Should Handle', 'textarea', 3, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'How do you envision the AI Agent integrating into your current workflow?', 'textarea', 4, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'Documentation for Training the AI Agent', 'textarea', 5, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'Available appointment slots & working hours', 'textarea', 6, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'How should AI handle urgent or emergency service requests?', 'textarea', 7, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'Are there different appointment types?', 'radio', 8, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'If yes, list appointment types', 'textarea', 9, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'Are certain services limited to specific time slots or technicians?', 'radio', 10, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'Should AI verify customer eligibility for services before booking?', 'radio', 11, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Configuration'), 'Should AI provide confirmation code or reference number after booking?', 'radio', 12, true, '["Yes", "No"]');

-- Continue with remaining blocks...
-- Call Routing and Escalation
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'Call Routing and Escalation'), 'Should AI transfer calls for complex issues?', 'radio', 1, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Call Routing and Escalation'), 'If yes, define escalation criteria', 'textarea', 2, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'Call Routing and Escalation'), 'Who should AI transfer calls to? (Names, Departments, Contact Methods)', 'textarea', 3, true, null);

-- AI Agent Customization & Persona
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'AI Agent Name', 'text', 1, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'Preferred Voice', 'select', 2, true, '["Male", "Female", "Neutral", "Specific Accent"]'),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'Specific Phrases, Greetings, or Language Preferences', 'textarea', 3, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'AI Response When Asked "Are You a Robot?"', 'textarea', 4, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'Deal-breakers or red flags the AI should look for when handling calls?', 'textarea', 5, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'Preferred AI tone & style', 'select', 6, true, '["Friendly", "Professional", "Formal", "Conversational", "Casual"]'),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'Should the AI recognize VIP customers or returning clients?', 'radio', 7, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'How should AI handle out-of-scope requests or unrecognized topics?', 'textarea', 8, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'Should AI escalate sensitive or urgent matters to a human agent?', 'radio', 9, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'Industry-specific terms or jargon the AI should be trained on?', 'textarea', 10, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'AI Agent Customization & Persona'), 'Sensitive words or phrases the AI should avoid using?', 'textarea', 11, false, null);

-- Expectations & Performance Metrics
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'Expectations & Performance Metrics'), 'What volume of leads should the AI agent process daily?', 'number', 1, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Expectations & Performance Metrics'), 'How will you measure AI agent success?', 'checkbox', 2, true, '["Booking Rate", "Resolution Rate", "Customer Satisfaction (CSAT)", "Response Time", "Lead Conversion", "Call Duration"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Expectations & Performance Metrics'), 'Preferred Review & Optimization Frequency', 'select', 3, true, '["Daily", "Weekly", "Bi-weekly", "Monthly", "Quarterly"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Expectations & Performance Metrics'), 'Key objections customers typically raise and how should AI respond?', 'textarea', 4, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Expectations & Performance Metrics'), 'Benchmarks for expected response time', 'text', 5, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Expectations & Performance Metrics'), 'Benchmarks for expected resolution time', 'text', 6, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Expectations & Performance Metrics'), 'Expectations and outcomes you are expecting from the AI agent', 'textarea', 7, true, null);

-- CRM & Tech Integration
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'CRM & Tech Integration'), 'CRM & Software Tools in Use', 'textarea', 1, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'CRM & Tech Integration'), 'Calendar or scheduling system used', 'select', 2, true, '["Google Calendar", "Outlook", "ServiceTitan", "Calendly", "Acuity", "Other"]'),
((SELECT id FROM public.question_blocks WHERE title = 'CRM & Tech Integration'), 'Technical Constraints or Compliance Requirements', 'textarea', 3, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'CRM & Tech Integration'), 'Phone Number for AI', 'radio', 4, true, '["Use Existing Number", "Assign New Number"]'),
((SELECT id FROM public.question_blocks WHERE title = 'CRM & Tech Integration'), 'If new number, preferred area code', 'text', 5, false, null);

-- Calendar & Scheduling
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Appointment Booking System Used', 'text', 1, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Available Scheduling Hours (Emergency vs. Regular)', 'textarea', 2, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Calendar Owner(s) & Number of Users', 'textarea', 3, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Notification Preferences for Booked Meetings', 'textarea', 4, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Should AI Send Confirmation Texts?', 'radio', 5, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Should AI handle scheduling, send links via SMS, or transfer to human?', 'select', 6, true, '["AI handles scheduling", "Send scheduling links via SMS", "Transfer to human", "Combination approach"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Overbooking, Rescheduling, and Cancellation Instructions', 'textarea', 7, true, null),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Should AI Send Post-Meeting Follow-ups?', 'radio', 8, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Should AI provide options for immediate transfer to a human?', 'radio', 9, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Should AI send reminders before appointment?', 'radio', 10, true, '["Yes", "No"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'If yes, when? (24 hrs, 1 hr before, etc.)', 'text', 11, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'Calendar & Scheduling'), 'Should AI follow up after service completion?', 'radio', 12, true, '["Yes", "No"]');

-- Scripts & Call Resources
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'Scripts & Call Resources'), 'Scripts for AI Agent (If Any)', 'textarea', 1, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'Scripts & Call Resources'), 'Example Call Recordings (Good & Bad) for Training', 'textarea', 2, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'Scripts & Call Resources'), 'Knowledge Base or Website for AI Reference', 'url', 3, false, null);

-- Feedback & Closing
INSERT INTO public.questions (block_id, question_text, question_type, order_index, is_required, options) VALUES
((SELECT id FROM public.question_blocks WHERE title = 'Feedback & Closing'), 'Preferred Feedback & Communication Method', 'select', 1, true, '["Email", "Phone", "Slack", "Project Management Tool", "In-person meetings"]'),
((SELECT id FROM public.question_blocks WHERE title = 'Feedback & Closing'), 'Additional Project-Specific Notes', 'textarea', 2, false, null),
((SELECT id FROM public.question_blocks WHERE title = 'Feedback & Closing'), 'Software Access Requirements', 'textarea', 3, false, null);