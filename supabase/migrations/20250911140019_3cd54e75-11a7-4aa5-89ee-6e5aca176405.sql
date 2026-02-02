-- Complete remaining basic quiz responses for Jonathan Smith (Internet Provider) - Fixed Version
INSERT INTO user_responses (user_id, question_id, response_value, response_status) VALUES
-- AI Agent Configuration Block (remaining questions)
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '7b0612a6-f891-472c-894b-3612efab7520', 'Emergency requests should be immediately transferred to our 24/7 emergency line. AI should collect basic information (location, nature of emergency) and provide the emergency contact number while initiating the transfer.', 'answered'), -- Emergency Handling
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '0c69c69f-2be8-4b75-861a-518e9a19d332', 'Yes', 'answered'), -- Different Appointment Types
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '5030636e-a583-4f11-bd4c-03b50addd46b', 'New Installation (2-4 hours)\nService Repair (1-2 hours)\nEquipment Upgrade (1 hour)\nTechnical Consultation (30 minutes)\nWiFi Optimization (1 hour)\nBusiness Setup (2-6 hours)', 'answered'), -- Appointment Types List
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '7992d97c-efdd-4390-baac-223b202b5472', 'Business installations require specialized technicians available Monday-Friday. Complex fiber installations need senior technicians with 2+ years experience. Emergency repairs have dedicated on-call staff.', 'answered'), -- Limited Services
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '732d3169-c8e1-4ed2-8338-547a090d3390', 'Yes, verify service availability at their address and check if they meet minimum requirements (clear line of sight for certain installations, property access permissions).', 'answered'), -- Verify Eligibility
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '3ed95d9a-f265-440a-a8d3-16a1b7561290', 'Yes, provide a confirmation code in format CF-YYYYMMDD-#### and send confirmation email/text with appointment details.', 'answered'), -- Confirmation Code

-- Call Routing and Escalation Block
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '6033e3cf-dcc7-4064-8807-fe8da6807a53', 'Yes', 'answered'), -- Transfer Complex Issues
('c81a61bd-66a6-4304-bf4b-094e735de9e3', 'a4c25a06-8f86-4fd2-81b9-2de05832be6e', 'Technical issues requiring advanced troubleshooting, billing disputes over $100, contract modifications, service complaints, requests for manager, and any issue AI cannot resolve in 2-3 attempts.', 'answered'), -- Escalation Criteria
('c81a61bd-66a6-4304-bf4b-094e735de9e3', 'da3e1b65-bdac-40c0-bd7a-112475471c9c', 'Sales Team: ext 201 (Sarah Johnson)\nTechnical Support: ext 301 (Mike Chen)\nBilling Department: ext 401 (Lisa Martinez)\nCustomer Relations Manager: ext 101 (David Thompson)\nEmergency Line: +1-555-NET-911', 'answered'), -- Transfer Contacts

-- AI Agent Customization & Persona Block  
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '03bf6e00-90e8-47ac-8b1c-204d8501e712', 'Alex from ConnectFirst', 'answered'), -- AI Agent Name
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '9c379cfe-c399-4938-98ed-b2f0a8cbd7d4', 'Professional, warm, clear speaking voice', 'answered'), -- Preferred Voice
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '83a70a33-eda8-4983-b7fd-e0104c44820c', 'Thank you for choosing ConnectFirst\nHow can I connect you today?\nLet me get you connected to the right person\nIs there anything else I can help you with today?', 'answered'), -- Specific Phrases
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '6ae6ac6d-0514-4284-bc7d-8e51aa0f7012', 'I am an AI assistant designed to help you quickly and efficiently. I work alongside our human team to provide you with the best possible service. How can I assist you today?', 'answered'), -- Robot Response
('c81a61bd-66a6-4304-bf4b-094e735de9e3', '66a818c6-9362-4d7e-8bbf-2b301d6bed70', 'Customers who are rude or abusive to staff, requests for illegal activities, competitors calling for information, customers who refuse to provide necessary verification for account access.', 'answered'); -- Deal-breakers