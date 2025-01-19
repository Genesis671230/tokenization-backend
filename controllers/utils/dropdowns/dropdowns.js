const Contact = require("../../../model/schema/contact");
const Location = require("../../../model/schema/location");
const Project = require("../../../model/schema/project");
const SubLocation = require("../../../model/schema/subLocation");

const propertyForm = async (req, res) => {
  const contacts = await Contact.find();
  const location = await Location.find();
  const project = await Project.find();

  res.send({ contacts, locations: location, projects: project});
};

module.exports = {
  propertyForm,
};
