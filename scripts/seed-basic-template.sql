-- Script to populate the Basic Template with all 121 questions
-- Template ID: 773be706-291f-48d8-b0db-899190e3b92f

DO $$
DECLARE
  template_id uuid := '773be706-291f-48d8-b0db-899190e3b92f';
  block_id uuid;
BEGIN
  -- Delete existing blocks and questions for this template (cascade delete)
  DELETE FROM question_blocks WHERE quiz_template_id = template_id;

  -- 1. Company Information (4 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Company Information', 'Basic contact and company details', 0, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'Full Name', 'text', true, 0, 'preset'),
    (block_id, 'Company Name', 'text', true, 1, 'preset'),
    (block_id, 'Email', 'text', true, 2, 'preset'),
    (block_id, 'Phone Number', 'text', true, 3, 'preset');

  -- 2. Business Overview (9 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Business Overview', 'Core business information and operations', 1, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'Company Name (How should the AI Agent refer to it?)', 'text', true, 0, 'preset'),
    (block_id, 'Hours of Operation and Emergency service availability', 'textarea', true, 1, 'preset'),
    (block_id, 'Key Products/Services to Highlight (e.g., installations, repairs, maintenance, inspections)', 'textarea', true, 2, 'preset'),
    (block_id, 'Industry & Type of Utility Service (Electricity, Gas, Water, HVAC, Internet, etc.)', 'text', true, 3, 'preset'),
    (block_id, 'Company Mission & Values AI Agent Should Embody', 'textarea', true, 4, 'preset'),
    (block_id, 'Overview of Current Business Operations', 'textarea', true, 5, 'preset'),
    (block_id, 'Definition of an Ideal Client for your Business', 'textarea', true, 6, 'preset'),
    (block_id, 'Areas Served (Cities, Zip Codes, or Regions Covered)', 'textarea', true, 7, 'preset'),
    (block_id, 'Any Seasonal Promotions, Discounts, or Service Packages AI Should Mention?', 'textarea', false, 8, 'preset');

  -- 3. Customers & Interactions (13 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Customers & Interactions', 'Customer service and interaction protocols', 2, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'Target Audience (B2B, B2C, Residential, Commercial, etc.)', 'text', true, 0, 'preset'),
    (block_id, 'Current Process for Handling Customer Interactions', 'textarea', true, 1, 'preset'),
    (block_id, 'Common Customer Questions & Issues', 'textarea', true, 2, 'preset'),
    (block_id, 'Typical Customer Interaction Flow', 'textarea', true, 3, 'preset'),
    (block_id, 'How should the AI greet and assist callers?', 'textarea', true, 4, 'preset'),
    (block_id, 'Should AI handle both new and existing customers? If yes, how should it verify accounts?', 'textarea', true, 5, 'preset'),
    (block_id, 'What are the customer inquiries AI should be trained to handle?', 'textarea', true, 6, 'preset'),
    (block_id, 'How should AI handle service outages, delays, or unexpected disruptions?', 'textarea', true, 7, 'preset'),
    (block_id, 'What details should AI collect before scheduling an appointment?', 'textarea', true, 8, 'preset'),
    (block_id, 'How should AI handle frustrated or upset customers?', 'textarea', true, 9, 'preset'),
    (block_id, 'Should AI offer self-service options (e.g., rescheduling, FAQs, bill inquiries)?', 'textarea', true, 10, 'preset'),
    (block_id, 'What tone of voice should the AI maintain?', 'text', true, 11, 'preset'),
    (block_id, 'How should the AI handle customers who are upset, frustrated, or aggressive?', 'textarea', true, 12, 'preset');

  -- 4. Leads & Qualification (11 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Leads & Qualification', 'Lead generation and qualification criteria', 3, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'How Leads Are Generated & Qualified', 'textarea', true, 0, 'preset'),
    (block_id, 'AI Actions per Lead Type (Transfer, Book, Take Message)', 'textarea', true, 1, 'preset'),
    (block_id, 'Call Transfer Number(s) for Different Situations', 'textarea', true, 2, 'preset'),
    (block_id, 'Should AI Confirm if the caller''s location is within the Service Area? If Yes, List Areas', 'textarea', true, 3, 'preset'),
    (block_id, 'Should AI Mention Pricing? If Yes, Provide Pricing Details', 'textarea', true, 4, 'preset'),
    (block_id, 'How should AI handle requests for a discount or price negotiation', 'textarea', true, 5, 'preset'),
    (block_id, 'Are there specific qualifying questions the AI should ask to determine lead quality?', 'textarea', true, 6, 'preset'),
    (block_id, 'What questions are most important of the qualifying questions?', 'textarea', true, 7, 'preset'),
    (block_id, 'Should AI prioritize high-intent leads for human follow-up? If so, how?', 'textarea', true, 8, 'preset'),
    (block_id, 'How should the AI handle repeat callers/customers?', 'textarea', true, 9, 'preset'),
    (block_id, 'How should AI respond to vague inquiries like "I''m just looking around"?', 'textarea', true, 10, 'preset');

  -- 5. AI Agent Configuration (10 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'AI Agent Configuration', 'Core AI agent setup and training', 4, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'Main Goals for AI Implementation (Support, Sales, etc.)', 'textarea', true, 0, 'preset'),
    (block_id, 'Current Challenges AI Should Address', 'textarea', true, 1, 'preset'),
    (block_id, 'Specific Tasks AI Should Handle', 'textarea', true, 2, 'preset'),
    (block_id, 'How do you envision the AI Agent integrating into your current workflow?', 'textarea', true, 3, 'preset'),
    (block_id, 'Documentation for Training the AI Agent', 'textarea', true, 4, 'preset'),
    (block_id, 'Available appointment slots & working hours (including weekends/holidays?)', 'textarea', true, 5, 'preset'),
    (block_id, 'How should AI handle urgent or emergency service requests?', 'textarea', true, 6, 'preset'),
    (block_id, 'Are there different appointment types?', 'textarea', true, 7, 'preset'),
    (block_id, 'Are certain services limited to specific time slots or technicians?', 'textarea', false, 8, 'preset'),
    (block_id, 'Should AI verify customer eligibility for services before booking?', 'textarea', true, 9, 'preset');

  -- 6. Call Routing and Escalation (2 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Call Routing and Escalation', 'Call transfer and escalation procedures', 5, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'Should AI transfer calls for complex issues? (If yes, define escalation criteria)', 'textarea', true, 0, 'preset'),
    (block_id, 'Who should AI transfer calls to? (Names, Departments, Contact Methods)', 'textarea', true, 1, 'preset');

  -- 7. AI Agent Customization & Persona (12 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'AI Agent Customization & Persona', 'AI personality and behavior settings', 6, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'AI Agent Name', 'text', true, 0, 'preset'),
    (block_id, 'Preferred Voice (Male, Female, Neutral, Accent)', 'text', true, 1, 'preset'),
    (block_id, 'Specific Phrases, Greetings, or Language Preferences', 'textarea', false, 2, 'preset'),
    (block_id, 'AI Response When Asked "Are You a Robot?"', 'textarea', true, 3, 'preset'),
    (block_id, 'Are there any deal-breakers or red flags the AI should look for when handling calls?', 'textarea', true, 4, 'preset'),
    (block_id, 'Preferred AI tone & style (Friendly, Professional, Formal, Conversational)', 'text', true, 5, 'preset'),
    (block_id, 'Should the AI recognize VIP customers or returning clients? If so, how?', 'textarea', true, 6, 'preset'),
    (block_id, 'How should AI handle out-of-scope requests or unrecognized topics?', 'textarea', true, 7, 'preset'),
    (block_id, 'Should the AI escalate sensitive or urgent matters to a human agent?', 'textarea', true, 8, 'preset'),
    (block_id, 'Are there industry-specific terms or jargon the AI should be trained on?', 'textarea', false, 9, 'preset'),
    (block_id, 'Are there sensitive words or phrases the AI should avoid using?', 'textarea', false, 10, 'preset'),
    (block_id, 'Any specific phrases or greetings AI should use or avoid?', 'textarea', false, 11, 'preset');

  -- 8. Expectations & Performance Metrics (7 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Expectations & Performance Metrics', 'Success metrics and performance goals', 7, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'What volume of leads should the AI agent process daily?', 'text', false, 0, 'preset'),
    (block_id, 'How will you measure the success of the AI agent?', 'textarea', true, 1, 'preset'),
    (block_id, 'Preferred Review & Optimization Frequency', 'text', true, 2, 'preset'),
    (block_id, 'What are key objections customers typically raise, and how should the AI respond?', 'textarea', true, 3, 'preset'),
    (block_id, 'Are there benchmarks for expected response time and resolution time?', 'textarea', false, 4, 'preset'),
    (block_id, 'What are the expectations and outcomes you are expecting from the AI agent?', 'textarea', true, 5, 'preset'),
    (block_id, 'How often will you like to review and optimize the performance of the AI agent?', 'text', true, 6, 'preset');

  -- 9. CRM & Tech Integration (6 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'CRM & Tech Integration', 'Technical systems and integrations', 8, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'CRM & Software Tools in Use', 'textarea', true, 0, 'preset'),
    (block_id, 'What calendar or scheduling system does your company use?', 'text', true, 1, 'preset'),
    (block_id, 'Login Credentials for Integration (if applicable)', 'textarea', false, 2, 'preset'),
    (block_id, 'Technical Constraints or Compliance Requirements (GDPR, HIPAA, etc.)', 'textarea', false, 3, 'preset'),
    (block_id, 'Phone Number for AI (Use Existing or Assign New?)', 'text', true, 4, 'preset'),
    (block_id, 'Area code for new number', 'text', false, 5, 'preset');

  -- 10. Calendar & Scheduling (12 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Calendar & Scheduling', 'Appointment booking and scheduling settings', 9, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'Appointment Booking System Used', 'text', true, 0, 'preset'),
    (block_id, 'Available Scheduling Hours (Emergency vs. Regular)', 'textarea', true, 1, 'preset'),
    (block_id, 'Calendar Owner(s) & Number of Users', 'text', true, 2, 'preset'),
    (block_id, 'Notification Preferences for Booked Meetings (Who Gets Alerts?)', 'textarea', true, 3, 'preset'),
    (block_id, 'Should AI Send Confirmation Texts?', 'textarea', true, 4, 'preset'),
    (block_id, 'Should AI handle scheduling, send scheduling links via SMS, or directly transfer calls to a human?', 'textarea', true, 5, 'preset'),
    (block_id, 'Overbooking, Rescheduling, and Cancellation Instructions', 'textarea', true, 6, 'preset'),
    (block_id, 'Should AI Send Post-Meeting Follow-ups?', 'textarea', true, 7, 'preset'),
    (block_id, 'Should AI provide options for immediate transfer to a human', 'textarea', true, 8, 'preset'),
    (block_id, 'Should AI send reminders before the appointment?', 'textarea', true, 9, 'preset'),
    (block_id, 'Should AI follow up after service completion?', 'textarea', true, 10, 'preset'),
    (block_id, 'Should AI provide a confirmation code or reference number after booking?', 'textarea', true, 11, 'preset');

  -- 11. Scripts & Call Resources (3 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Scripts & Call Resources', 'Training materials and reference documentation', 10, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'Scripts for AI Agent (If Any)', 'textarea', false, 0, 'preset'),
    (block_id, 'Example Call Recordings (Good & Bad) for Training', 'textarea', false, 1, 'preset'),
    (block_id, 'Knowledge Base or Website for AI Reference', 'text', false, 2, 'preset');

  -- 12. Feedback & Closing (2 questions)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Feedback & Closing', 'Final notes and communication preferences', 11, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'Preferred Feedback & Communication Method', 'text', true, 0, 'preset'),
    (block_id, 'Additional Project-Specific Notes', 'textarea', false, 1, 'preset');

  -- 13. Software Access (1 question)
  INSERT INTO question_blocks (quiz_template_id, title, description, order_index, is_basic_block)
  VALUES (template_id, 'Software Access', 'Integration credentials and access', 12, true)
  RETURNING id INTO block_id;

  INSERT INTO questions (block_id, question_text, question_type, is_required, order_index, question_source)
  VALUES
    (block_id, 'Kindly provide access to any software that the AI agent needs to integrate with (if any)', 'textarea', false, 0, 'preset');

  RAISE NOTICE 'Successfully added all 121 questions to Basic Template';
END $$;
