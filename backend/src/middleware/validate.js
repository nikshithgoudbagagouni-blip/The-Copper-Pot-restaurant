function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.safeParse(req[source] ?? {});
    if (!parsed.success) {
      const issues = (parsed.error.issues || parsed.error.errors || []).map((i) => ({
        field: (i.path || []).join('.'),
        message: i.message
      }));
      return res.status(400).json({
        success: false,
        error: issues[0]?.message || 'Validation failed',
        details: issues
      });
    }
    if (source === 'query') {
      req.validatedQuery = parsed.data;
    } else if (source === 'params') {
      req.validatedParams = parsed.data;
    } else {
      req.body = parsed.data;
    }
    return next();
  };
}

module.exports = { validate };
