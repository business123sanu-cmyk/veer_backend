import nodemailer from 'nodemailer';

export const sendEmail = async (options: { email: string; subject: string; message: string }) => {
  const host = process.env.EMAIL_HOST;
  const port = Number(process.env.EMAIL_PORT);
  const user = process.env.EMAIL_USERNAME;
  const pass = process.env.EMAIL_PASSWORD;

  if (!host || !user || !pass) {
    console.error('Email configuration missing in environment variables.');
    throw new Error('Email configuration missing');
  }

  const transporter = nodemailer.createTransport({
    host: host,
    port: port,
    secure: false, // true for 465, false for other ports (587)
    auth: {
      user: user,
      pass: pass,
    },
  });

  const mailOptions = {
    from: `"Veer Electronics" <${user}>`,
    to: options.email,
    subject: options.subject,
    html: options.message, // Changed from text to html
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`Email sent to ${options.email}`);
  } catch (error) {
    console.error('Error sending email:', error);
    throw error;
  }
};
