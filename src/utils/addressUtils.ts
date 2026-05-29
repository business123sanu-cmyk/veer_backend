interface Address {
  id: string;
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  isDefault: boolean;
}

export const addressExists = (existingAddresses: Address[], newAddress: Omit<Address, 'id' | 'isDefault'>): boolean => {
  return existingAddresses.some(
    (addr) =>
      addr.street.toLowerCase() === newAddress.street.toLowerCase() &&
      addr.city.toLowerCase() === newAddress.city.toLowerCase() &&
      addr.state.toLowerCase() === newAddress.state.toLowerCase() &&
      addr.zipCode === newAddress.zipCode &&
      addr.country.toLowerCase() === newAddress.country.toLowerCase()
  );
};
