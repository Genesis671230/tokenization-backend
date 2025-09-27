const mongoose = require('mongoose');
require('dotenv').config();

// Import schemas
const Investor = require('../model/schema/investor');
const Order = require('../model/schema/order');
const SPV = require('../model/schema/spv');

const DATABASE_URL = process.env.DB_URL || "mongodb://127.0.0.1:27017";
const DATABASE = process.env.DB || "erc3643_saas";

async function createSampleData() {
  try {
    // Connect to MongoDB
    await mongoose.connect(`${DATABASE_URL}/${DATABASE}`);
    console.log('Connected to MongoDB');

    // Clear existing data
    await Investor.deleteMany({});
    await Order.deleteMany({});
    await SPV.deleteMany({});
    console.log('Cleared existing data');

    // Create sample SPVs
    const sampleSPVs = [
      {
        legal_name: "ADNOC Digital Assets SPV",
        jurisdiction: "AE",
        regulatory_zone: "ADGM",
        entity_type: "SPV",
        company_number: "ADGM-001234",
        primary_regulator: "FSRA",
        incorporation_date: new Date('2023-06-15'),
        financial_year_end: "12-31",
        business_description: "Special Purpose Vehicle established for the tokenization of ADNOC's digital assets, providing institutional and professional investors with exposure to strategic energy infrastructure projects through compliant security tokens.",
        directors: [
          { name: "Ahmed Al-Rashid", role: "ceo", nationality: "AE" },
          { name: "Sarah Mohammed", role: "cfo", nationality: "AE" }
        ],
        bank_accounts: [
          { 
            bank_name: "ADCB", 
            account_name: "ADNOC Digital Assets SPV", 
            account_number: "012345678901", 
            iban: "AE070330000001234567890", 
            currency: "AED" 
          },
          { 
            bank_name: "HSBC UAE", 
            account_name: "ADNOC Digital Assets SPV USD", 
            account_number: "987654321098", 
            iban: "AE070330000009876543210", 
            currency: "USD" 
          }
        ],
        licenses: [{
          license_type: "digital_asset",
          license_number: "FSRA-SPV-2024-001",
          regulator: "FSRA",
          jurisdiction: "AE",
          issued_at: new Date('2024-01-15'),
          expires_at: new Date('2026-01-15')
        }],
        target_investors: ["professional", "institutional"],
        authorized_token_types: ["asset_backed", "equity"]
      },
      {
        legal_name: "Singapore Green Finance Fund",
        jurisdiction: "SG",
        regulatory_zone: "singapore",
        entity_type: "Fund",
        company_number: "SG-200012345A",
        primary_regulator: "MAS",
        incorporation_date: new Date('2023-12-01'),
        financial_year_end: "03-31",
        business_description: "Collective Investment Scheme focused on sustainable finance and green technology investments across Southeast Asia, offering tokenized exposure to ESG-compliant infrastructure and renewable energy projects.",
        directors: [
          { name: "Li Wei Chen", role: "director", nationality: "SG" },
          { name: "Priya Sharma", role: "secretary", nationality: "SG" }
        ],
        bank_accounts: [
          { 
            bank_name: "DBS Bank", 
            account_name: "Singapore Green Finance Fund", 
            account_number: "701234567890", 
            iban: "SG021234567890123456", 
            currency: "SGD" 
          },
          { 
            bank_name: "UOB", 
            account_name: "Singapore Green Finance Fund USD", 
            account_number: "709876543210", 
            iban: "SG029876543210987654", 
            currency: "USD" 
          }
        ],
        licenses: [{
          license_type: "collective_investment_scheme",
          license_number: "MAS-CIS-2024-002",
          regulator: "MAS",
          jurisdiction: "SG",
          issued_at: new Date('2024-02-01'),
          expires_at: new Date('2027-02-01')
        }],
        target_investors: ["accredited", "professional", "institutional"],
        authorized_token_types: ["fund_units", "asset_backed"]
      }
    ];

    const createdSPVs = await SPV.insertMany(sampleSPVs);
    console.log('Created sample SPVs:', createdSPVs.length);

    // Create sample investors (simplified for now)
    const sampleInvestors = [
      {
        wallet_address: "0x742d35e19c4c67e1a0542729a64b9c15e45dca1f",
        jurisdiction: "SG",
        profile: {
          full_name: "John Smith",
          email: "john.smith@example.com"
        }
      },
      {
        wallet_address: "0x8e8c123e32f4e4d2a0d5c0b8e3f2a1b9d5c4e7f8",
        jurisdiction: "AE", 
        profile: {
          full_name: "Sarah Johnson",
          email: "sarah.johnson@example.com"
        }
      },
      {
        wallet_address: "0xa1b2c3d4e5f6789012345678901234567890abcd",
        jurisdiction: "CH",
        profile: {
          full_name: "Hans Mueller", 
          email: "hans.mueller@example.com"
        }
      }
    ];

    const createdInvestors = await Investor.insertMany(sampleInvestors);
    console.log('Created sample investors:', createdInvestors.length);

    // Create sample orders (simplified)
    const sampleOrders = [
      {
        order_number: "ORD-2024-0001",
        investor_wallet: "0x742d35e19c4c67e1a0542729a64b9c15e45dca1f",
        spv_id: createdSPVs[0]._id,
        token_address: "0x1234567890abcdefabcdef1234567890abcdef12",
        token_symbol: "ADNOC",
        investment_amount: 50000,
        investment_currency: "USD",
        expected_token_amount: "4807.69",
        payment_method: "wallet",
        network_id: 11155111,
        delivery_address: "0x742d35e19c4c67e1a0542729a64b9c15e45dca1f",
        status: "allocated",
        jurisdiction: "SG",
        eligibility_snapshot: {
          eligible: true,
          reasons: ["KYC verified", "AML cleared"],
          checked_at: new Date()
        },
        payment_details: {
          method: "wallet",
          currency: "USD"
        },
        net_investment: 50000,
        token_price: 10.40,
        investor_contact: {
          name: "John Smith",
          email: "john.smith@example.com"
        },
        declarations: {
          terms_accepted: true,
          us_person: false,
          pep_status: "none",
          marketing_consent: true
        }
      },
      {
        order_number: "ORD-2024-0002", 
        investor_wallet: "0x8e8c123e32f4e4d2a0d5c0b8e3f2a1b9d5c4e7f8",
        spv_id: createdSPVs[0]._id,
        token_address: "0x1234567890abcdefabcdef1234567890abcdef12",
        token_symbol: "ADNOC",
        investment_amount: 75000,
        investment_currency: "USD",
        expected_token_amount: "7211.54",
        payment_method: "wallet",
        network_id: 11155111,
        delivery_address: "0x8e8c123e32f4e4d2a0d5c0b8e3f2a1b9d5c4e7f8",
        status: "allocated",
        jurisdiction: "AE",
        eligibility_snapshot: {
          eligible: true,
          reasons: ["Professional client verified"],
          checked_at: new Date()
        },
        payment_details: {
          method: "wallet",
          currency: "USD"
        },
        net_investment: 75000,
        token_price: 10.40,
        investor_contact: {
          name: "Sarah Johnson",
          email: "sarah.johnson@example.com"
        },
        declarations: {
          terms_accepted: true,
          us_person: false,
          pep_status: "none",
          marketing_consent: false
        }
      }
    ];

    const createdOrders = await Order.insertMany(sampleOrders);
    console.log('Created sample orders:', createdOrders.length);

    console.log('\n✅ Sample data created successfully!');
    console.log(`📊 Created ${createdSPVs.length} SPVs, ${createdInvestors.length} investors, and ${createdOrders.length} orders`);
    console.log('\n🎯 You can now test the following endpoints:');
    console.log('- GET /api/v1/investors (investor list with analytics)');
    console.log('- GET /api/v1/portfolio/investor/{wallet} (portfolio data)');
    console.log('- GET /api/v1/investments/spv/{spvId}/orders (SPV orders)');

  } catch (error) {
    console.error('Error creating sample data:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
    process.exit(0);
  }
}

createSampleData(); 