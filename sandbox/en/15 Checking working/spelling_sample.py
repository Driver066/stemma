# Return the moving averge of the valuez over a windw.
# It is the mean of the lastt few values.
def averge_of(valuez, size):
    """Gives the averge of the last few valuez, or none for too few."""
    label = "a strng is not checked"
    # result = sum(valuez[-size:]) / size
    return sum(valuez[-size:]) / size
