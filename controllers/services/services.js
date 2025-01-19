const ServiceEntry = require('../../model/schema/serviceEntry');
const ServiceEntryData = require('../../model/schema/serviceEntryData');
const mongoose = require('mongoose');
const User = require('../../model/schema/user');

// Get all services
exports.getServices = async (req, res) => {
  try {
    const services = await ServiceEntry.find()
    res.json(services);
  } catch (error) {
    console.error('Get services error:', error);
    res.status(500).json({ error: 'Failed to fetch services' });
  }
};

// Get single service
exports.getService = async (req, res) => {
  try {
    const { serviceId } = req.params;
    const service = await ServiceEntry.findOne({ serviceId })
      .select('name id required_fields')
      .lean();

    if (!service) {
      return res.status(404).json({ error: 'Service not found' });
    }

    res.json(service);
  } catch (error) {
    console.error('Get service error:', error);
    res.status(500).json({ error: 'Failed to fetch service' });
  }
};

// Create service entry
exports.createServiceEntry = async (req, res) => {
  try {
    const { serviceId } = req.params;
    const { data } = req.body;
    const customerId = req.body.customerId; // From auth middleware
    if (!customerId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Get service definition
    const service = await ServiceEntry.findOne({id: serviceId });
    if (!service) {
        return res.status(404).json({ error: 'Service not found' });
    }


    // Validate required fields
    const validationErrors = [];
    service.required_fields.forEach(field => {
      const value = data[field.name];
      
      // Check if field is required and missing
      if (!value) {
        validationErrors.push({
          field: field.name,
          message: field.validation_error_message.en
        });
        return;
      }

      // Validate based on field type
      switch (field.type) {
        case 'number':
          if (isNaN(value)) {
            validationErrors.push({
              field: field.name,
              message: 'Must be a number'
            });
          }
          break;
        case 'date':
          if (isNaN(new Date(value).getTime())) {
            validationErrors.push({
              field: field.name,
              message: 'Must be a valid date'
            });
          }
          break;
        case 'option':
          if (field.options && !field.options.some(opt => opt.name === value)) {
            validationErrors.push({
              field: field.name,
              message: 'Invalid option selected'
            });
          }
          break;
      }

      // Validate using regex if provided
      if (field.validation && !new RegExp(field.validation).test(String(value))) {
        validationErrors.push({
          field: field.name,
          message: field.validation_error_message.en
        });
      }
    });

    if (validationErrors.length > 0) {
      return res.status(400).json({ errors: validationErrors });
    }

    // Create and save entry
    const entry = new ServiceEntryData({
      serviceId: serviceId,
      serviceName: service.name,
      customerId,
      data,
      metadata: {
        submittedAt: new Date(),
        ipAddress: req.ip,
        userAgent: req.get('user-agent')
      }
    });
    console.log(entry,"our service");

    const customerEntry = await User.findOne({_id: customerId});

    if(customerEntry){
      customerEntry.entries.push(entry);
      customerEntry.entryStats.total += 1;
      customerEntry.entryCount += 1;
      customerEntry.lastEntryDate = new Date();
      await customerEntry.save();
    }
    await entry.save();
    res.status(201).json(entry);

  } catch (error) {
    console.error('Create entry error:', error);
    res.status(500).json({ error: 'Failed to create entry' });
  }
};

// Get service entries
// Get service entries
exports.getServiceEntries = async (req, res) => {
    try {
      const { sort = 'metadata.submittedAt', order = 'desc', service, page = 1, limit = 10 } = req.query;
      const {serviceId} = req.params;
      const query = {};
      if (serviceId) {
        query.serviceId = serviceId;
      }
  
      const [entries, total] = await Promise.all([
        ServiceEntryData.find(query)
          .sort({ [sort]: order === 'desc' ? -1 : 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .populate('customerId', 'name email')
          .lean(),
        ServiceEntryData.countDocuments(query)
      ]);
  
      res.json({
        entries,
        pagination: {
          total,
          page: Number(page),
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get entries error:', error);
      res.status(500).json({ error: 'Failed to fetch entries' });
    }
  };

// Get user entries
exports.getUserEntries = async (req, res) => {
    try {
      const { customerId } = req.params;
      const { sort = 'metadata.submittedAt', order = 'desc', page = 1, limit = 10, serviceId } = req.query;
  
      // Create a filter object for the query
      const query = { customerId: customerId }; // Start with customerId

      if(serviceId){
        query.serviceId = serviceId;
      }
  
      const [entries, total] = await Promise.all([
          ServiceEntryData.find(query)
            .sort({ [sort]: order === 'desc' ? -1 : 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            // .populate('serviceId', 'name')
            .lean(),
          ServiceEntryData.countDocuments(query)
        ]);
  
      console.log(entries, "entries");
  
      res.json({
          entries,
          pagination: {
            total,
            page: Number(page),
            pages: Math.ceil(total / limit)
          }
        });
    } catch (error) {
      console.log(error, "error");
      res.status(500).json({ error: 'Failed to fetch entries' });
    }
  };

  exports.getUserTotalEntries = async (req, res) => {
    try {
      const { customerId } = req.params;
      const query = { customerId: customerId };
      const [entries, total] = await Promise.all([
        ServiceEntryData.find(query),
        ServiceEntryData.countDocuments(query)
      ]);
      console.log(entries, "entries");
      res.json({ entries,total });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch total entries' });
    }
  };
// Get entry statistics
exports.getEntryStats = async (req, res) => {
  try {
    const customerId = req.body.customerId;
    
    if (!customerId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const stats = await ServiceEntryData.aggregate([
      { $match: { customerId: mongoose.Types.ObjectId(customerId) } },
      {
        $group: {
          _id: {
            serviceId: '$serviceId',
            status: '$status'
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.serviceId': 1, '_id.status': 1 } }
    ]);
    console.log(stats,"stats");
    res.json(stats);
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
};

// Search entries
exports.searchEntries = async (req, res) => {
  try {
    const { query } = req.query;
    // Implement search logic here
    res.json([]);
  } catch (error) {
    res.status(500).json({ error: 'Failed to search entries' });
  }
};

// Get entries by date range
exports.getEntriesByDateRange = async (req, res) => {
  try {
    const { start, end } = req.query;
    // Implement date range filter here
    res.json([]);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch entries by date range' });
  }
};

// Monthly report
exports.getMonthlyReport = async (req, res) => {
  try {
    const monthlyData = await ServiceEntryData.aggregate([
      {
        $group: {
          _id: { $month: "$metadata.submittedAt" },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    res.json(monthlyData);
  } catch (error) {
    console.error('Get monthly report error:', error);
    res.status(500).json({ error: 'Failed to fetch monthly report' });
  }
};

// Weekly report
exports.getWeeklyReport = async (req, res) => {
  try {
    const weeklyData = await ServiceEntryData.aggregate([
      {
        $group: {
          _id: { $week: "$metadata.submittedAt" },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    res.json(weeklyData);
  } catch (error) {
    console.error('Get weekly report error:', error);
    res.status(500).json({ error: 'Failed to fetch weekly report' });
  }
};

// Most used service
exports.getMostUsedService = async (req, res) => {
  try {
    const mostUsedService = await ServiceEntryData.aggregate([
      {
        $group: {
          _id: "$serviceId",
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 1 },
      {
        $lookup: {
          from: "services",
          localField: "_id",
          foreignField: "id",
          as: "serviceDetails"
        }
      },
      {
        $unwind: "$serviceDetails"
      }
    ]);

    if (mostUsedService.length === 0) {
      return res.status(404).json({ error: 'No service found' });
    }

    res.json(mostUsedService[0]);
  } catch (error) {
    console.error('Get most used service error:', error);
    res.status(500).json({ error: 'Failed to fetch most used service' });
  }
};